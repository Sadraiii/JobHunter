import { Prisma } from "@prisma/client";
import { db } from "../db";
import { runAnalysis } from "../ai/analyse";
import { friendlyAiError } from "../ai/client";
import { RELEVANT } from "../scoring";
import { nextRun } from "../schedule";
import { getConnector } from "../sources/registry";
import { BlockedError } from "../sources/http";
import type { RawListing } from "../sources/types";
import { canonicalUrl, cleanText, fingerprint } from "../text";
import { applyFilters, dedupeBatch, preScore } from "./filters";
import { aiConfigured } from "../ai/config";

const MAX_FULLTEXT_FETCHES = 40;

export async function runSearchSession(sessionId: string) {
  const session = await db.searchSession.findUnique({ where: { id: sessionId }, include: { searchProfile: true } });
  if (!session || session.status !== "QUEUED") return;
  const profile = session.searchProfile;
  const userId = session.userId;

  const log = async (message: string, level: "info" | "warn" | "error" = "info", source?: string) => {
    await db.searchEvent.create({ data: { sessionId, message, level, source } });
  };
  const setPhase = (phase: string, data: Prisma.SearchSessionUpdateInput = {}) =>
    db.searchSession.update({ where: { id: sessionId }, data: { phase, ...data } });
  const isCancelled = async () => (await db.searchSession.findUnique({ where: { id: sessionId }, select: { cancelRequested: true } }))?.cancelRequested ?? true;

  if (!profile) {
    await setPhase("Search profile was deleted", { status: "FAILED", finishedAt: new Date() });
    return;
  }

  await setPhase("Starting", { status: "RUNNING", startedAt: new Date() });

  try {
    // 1. Collect
    const collected: RawListing[] = [];
    for (const sourceId of session.sources) {
      if (await isCancelled()) break;
      const connector = getConnector(sourceId);
      if (!connector) {
        await log(`Unknown source “${sourceId}” skipped.`, "warn");
        continue;
      }
      if (!connector.automated || !connector.search) {
        await log(`${connector.name} can't be searched automatically. Use the “Open on ${connector.name}” links and import the jobs you like.`, "info", sourceId);
        continue;
      }
      await setPhase(`Searching ${connector.name}…`);
      try {
        const items = await connector.search(profile, { log: (m, l) => log(m, l, sourceId), isCancelled });
        collected.push(...items);
        await db.jobSource.update({ where: { id: sourceId }, data: { lastStatus: "ok", lastMessage: `${items.length} listings`, lastCheckedAt: new Date() } });
      } catch (e) {
        const blocked = e instanceof BlockedError;
        await db.jobSource.update({ where: { id: sourceId }, data: { lastStatus: blocked ? "blocked" : "error", lastMessage: (e as Error).message.slice(0, 500), lastCheckedAt: new Date() } });
        await db.searchSession.update({ where: { id: sessionId }, data: { errorCount: { increment: 1 } } });
        if (!blocked) await log(`${connector.name} failed: ${(e as Error).message}`, "error", sourceId);
      }
    }

    const unique = dedupeBatch(collected);
    await setPhase("Removing duplicates and unwanted listings…", { foundCount: unique.length });
    await log(`Found ${unique.length} listing${unique.length === 1 ? "" : "s"} in total.`);

    // 2. Filter + store
    const newJobs: { id: string; pre: number; sourceId: string; url: string; complete: boolean }[] = [];
    let filtered = 0;
    let duplicates = 0;
    for (const it of unique) {
      const f = applyFilters(profile, it);
      if (!f.keep) {
        filtered++;
        continue;
      }
      const canon = canonicalUrl(it.url);
      const fp = fingerprint(it.title, it.company ?? "", it.location ?? "");
      const existing = await db.jobListing.findFirst({ where: { userId, OR: [{ canonicalUrl: canon }, { fingerprint: fp }] } });
      if (existing) {
        duplicates++;
        await db.jobListing.update({
          where: { id: existing.id },
          data: {
            lastSeenAt: new Date(),
            timesSeen: { increment: 1 },
            alsoSeenAt: existing.canonicalUrl !== canon && !existing.alsoSeenAt.includes(canon) ? { push: canon } : undefined,
          },
        });
        await db.searchSessionJob.upsert({ where: { sessionId_jobId: { sessionId, jobId: existing.id } }, create: { sessionId, jobId: existing.id, isNew: false }, update: {} });
        continue;
      }
      try {
        const job = await db.jobListing.create({
          data: {
            userId,
            sourceId: it.sourceId,
            externalId: it.externalId,
            url: it.url,
            canonicalUrl: canon,
            fingerprint: fp,
            title: it.title.slice(0, 300),
            company: (it.company ?? "").slice(0, 200),
            location: (it.location ?? "").slice(0, 200),
            category: (it.category ?? "").slice(0, 100),
            employmentType: (it.employmentType ?? "").slice(0, 100),
            postedAt: it.postedAt,
            distanceKm: f.distanceKm ?? null,
            description: it.description
              ? { create: { text: cleanText(it.description), isComplete: Boolean(it.descriptionIsComplete), fetchedFrom: it.url } }
              : undefined,
            events: { create: { userId, type: "discovered", message: `Found on ${getConnector(it.sourceId)?.name ?? it.sourceId} by “${profile.name}”` } },
            sessions: { create: { sessionId, isNew: true } },
          },
        });
        newJobs.push({ id: job.id, pre: preScore(profile, it), sourceId: it.sourceId, url: it.url, complete: Boolean(it.descriptionIsComplete) });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") duplicates++;
        else throw e;
      }
    }
    await setPhase("Saved new listings", { newCount: newJobs.length, duplicateCount: duplicates, filteredCount: filtered });
    await log(`${newJobs.length} new, ${duplicates} already known, ${filtered} filtered out by your preferences.`);

    // 3. Read the full ads (when the source allows it)
    newJobs.sort((a, b) => b.pre - a.pre);
    const toRead = newJobs.filter((j) => !j.complete).slice(0, MAX_FULLTEXT_FETCHES);
    if (toRead.length && !(await isCancelled())) {
      await setPhase(`Reading ${toRead.length} job ads…`);
      let read = 0;
      let blockedOnce = false;
      for (const j of toRead) {
        if (await isCancelled()) break;
        const connector = getConnector(j.sourceId);
        if (!connector?.fetchFullText || blockedOnce) continue;
        try {
          const full = await connector.fetchFullText(j.url);
          if (full) {
            await db.jobDescription.upsert({
              where: { jobId: j.id },
              create: { jobId: j.id, text: cleanText(full.text), isComplete: true, fetchedFrom: full.finalUrl },
              update: { text: cleanText(full.text), isComplete: true, fetchedFrom: full.finalUrl, fetchedAt: new Date() },
            });
            read++;
          }
        } catch (e) {
          if (e instanceof BlockedError && e.reason !== "robots") {
            blockedOnce = true; // don't keep knocking
            await log(`Stopped reading full ads: ${e.message}. Analysis will use the short feed text.`, "warn");
          }
        }
      }
      await log(`Read the full text of ${read} ad${read === 1 ? "" : "s"}${read < toRead.length ? `; the rest will be analysed from their short descriptions` : ""}.`);
    }

    // 4. Analyse
    if (profile.autoAnalyse && newJobs.length && !(await isCancelled())) {
      if (!aiConfigured()) {
        await log("Skipped analysis: AI is not set up on the server (no Anthropic API key or Bedrock).", "warn");
      } else {
        const budget = Number.parseInt(process.env.MAX_ANALYSES_PER_RUN ?? "25", 10) || 25;
        const batch = newJobs.slice(0, budget);
        if (newJobs.length > budget) await log(`Analysing the ${budget} most promising of ${newJobs.length} new listings (limit set by MAX_ANALYSES_PER_RUN). The rest can be analysed from Opportunities.`);
        await db.jobListing.updateMany({ where: { id: { in: batch.map((j) => j.id) } }, data: { analysisState: "queued" } });
        let analysed = 0;
        let relevant = 0;
        let failedInRow = 0;
        const queue = [...batch];
        const workerFn = async () => {
          for (let j = queue.shift(); j; j = queue.shift()) {
            if (await isCancelled()) return;
            await db.jobListing.update({ where: { id: j.id }, data: { analysisState: "running" } });
            try {
              const r = await runAnalysis(j.id, userId);
              analysed++;
              failedInRow = 0;
              if (r.relevant) relevant++;
              await db.searchSession.update({ where: { id: sessionId }, data: { analysedCount: analysed, relevantCount: relevant, phase: `Analysing job descriptions… ${analysed} of ${batch.length}` } });
            } catch (e) {
              failedInRow++;
              await db.jobListing.update({ where: { id: j.id }, data: { analysisState: "failed" } });
              await log(`Analysis failed for one listing: ${friendlyAiError(e)}`, "warn");
              if (failedInRow >= 3) {
                queue.length = 0;
                await log("Stopped analysing after repeated errors.", "error");
              }
            }
          }
        };
        await setPhase(`Analysing job descriptions… 0 of ${batch.length}`);
        await Promise.all([workerFn(), workerFn()]);
        await db.jobListing.updateMany({ where: { id: { in: batch.map((j) => j.id) }, analysisState: "queued" }, data: { analysisState: "none" } });
        await log(`${analysed} jobs analysed. ${relevant} relevant opportunit${relevant === 1 ? "y" : "ies"} identified (score ${RELEVANT()}% or higher).`);
      }
    }

    const cancelled = await isCancelled();
    const final = await db.searchSession.update({
      where: { id: sessionId },
      data: { status: cancelled ? "CANCELLED" : "COMPLETED", phase: cancelled ? "Stopped" : "Finished", finishedAt: new Date() },
    });
    await db.searchProfile.update({
      where: { id: profile.id },
      data: { lastRunAt: new Date(), nextRunAt: nextRun(profile.schedule, profile.scheduleHour, new Date(), { justRan: true }) },
    });
    if (!cancelled && session.trigger === "SCHEDULED" && final.newCount > 0) {
      await db.notification.create({
        data: {
          userId,
          kind: "search_complete",
          title: `${final.newCount} new job${final.newCount === 1 ? "" : "s"} from “${profile.name}”`,
          body: final.relevantCount ? `${final.relevantCount} look relevant.` : "",
          href: `/search/${sessionId}`,
        },
      });
    }
  } catch (e) {
    await log(`Search failed: ${(e as Error).message}`, "error");
    await setPhase("Failed", { status: "FAILED", finishedAt: new Date() });
  }
}
