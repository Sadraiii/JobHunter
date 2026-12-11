import { db } from "./db";
import { claimNext, complete, enqueue, fail, releaseStale } from "./queue";
import { runSearchSession } from "./search/runner";
import { runAnalysis } from "./ai/analyse";
import { extractProfileFromText } from "./ai/extractProfile";
import { AiRefusalError, AiUnavailableError, friendlyAiError } from "./ai/client";
import { ensureSourceRows } from "./sources/registry";
import { extractText, readStoredFile, sniffType } from "./documents";
import { nextRun } from "./schedule";
import { writeApplication } from "./ai/write";
import type { StyleKey } from "./ai/writingRules";
import { aiConfigured } from "./ai/config";

const log = (...a: unknown[]) => console.log(`[worker ${new Date().toISOString()}]`, ...a);

async function handle(job: NonNullable<Awaited<ReturnType<typeof claimNext>>>) {
  const payload = job.payload as Record<string, string>;
  switch (job.type) {
    case "write_application": {
      const app = await writeApplication({
        userId: payload.userId,
        jobId: payload.jobId,
        style: payload.style as StyleKey,
        customStyle: payload.customStyle ?? "",
        extraNotes: payload.extraNotes ?? "",
      });
      await db.backgroundJob.update({ where: { id: job.id }, data: { result: { applicationId: app.id } } });
      const j = await db.jobListing.findUnique({ where: { id: payload.jobId } });
      if (j && (j.status === "NEW" || j.status === "INTERESTED")) {
        await db.jobListing.update({ where: { id: j.id }, data: { status: "APPLICATION_GENERATED" } });
        await db.jobEvent.create({ data: { userId: payload.userId, jobId: j.id, type: "status", message: "Status: Application generated" } });
      }
      await db.jobEvent.create({ data: { userId: payload.userId, jobId: payload.jobId, type: "application", message: "Application written" } });
      return;
    }
    case "run_search":
      await runSearchSession(payload.sessionId);
      return;
    case "analyse_job": {
      await db.jobListing.updateMany({ where: { id: payload.jobId, userId: payload.userId }, data: { analysisState: "running" } });
      try {
        await runAnalysis(payload.jobId, payload.userId);
      } catch (e) {
        await db.jobListing.updateMany({ where: { id: payload.jobId }, data: { analysisState: "failed" } });
        throw e;
      }
      return;
    }
    case "extract_document": {
      const doc = await db.document.findUnique({ where: { id: payload.documentId } });
      if (!doc) return;
      try {
        let text = doc.extractedText;
        if (!text) {
          const buf = await readStoredFile(doc.storageKey);
          const type = sniffType(buf);
          if (!type) throw new Error("Unsupported file");
          text = await extractText(buf, type);
          if (!text || text.length < 30) throw new Error("No readable text found. If this is a scanned PDF, please upload a Word version or a text-based PDF.");
          await db.document.update({ where: { id: doc.id }, data: { extractedText: text } });
        }
        // Only CVs are turned into structured profile suggestions.
        if (doc.kind === "CV") {
          if (!aiConfigured()) {
            await db.document.update({ where: { id: doc.id }, data: { extractionStatus: "FAILED", extractionError: "Text extracted, but structuring it into your profile needs AI set up on the server (an Anthropic API key or Bedrock)." } });
            return;
          }
          const structured = await extractProfileFromText(text, doc.kind);
          await db.document.update({ where: { id: doc.id }, data: { extractedProfile: structured, extractionStatus: "EXTRACTED", extractionError: null } });
        } else {
          await db.document.update({ where: { id: doc.id }, data: { extractionStatus: "REVIEWED", extractionError: null } });
        }
      } catch (e) {
        await db.document.update({ where: { id: doc.id }, data: { extractionStatus: "FAILED", extractionError: friendlyAiError(e).slice(0, 500) } });
        if (e instanceof AiUnavailableError || e instanceof AiRefusalError) return;
        throw e;
      }
      return;
    }
    default:
      throw new Error(`Unknown job type ${job.type}`);
  }
}

async function scheduleTick() {
  const due = await db.searchProfile.findMany({ where: { schedule: { not: "OFF" }, nextRunAt: { lte: new Date() } } });
  for (const p of due) {
    const running = await db.searchSession.count({ where: { searchProfileId: p.id, status: { in: ["QUEUED", "RUNNING"] } } });
    await db.searchProfile.update({ where: { id: p.id }, data: { nextRunAt: nextRun(p.schedule, p.scheduleHour, new Date(), { justRan: true }) } });
    if (running) continue;
    const s = await db.searchSession.create({
      data: { userId: p.userId, searchProfileId: p.id, profileName: p.name, trigger: "SCHEDULED", sources: p.sources },
    });
    await enqueue("run_search", { sessionId: s.id }, p.userId);
    log(`scheduled search for profile ${p.id}`);
  }
  // Reminders that are due become notifications (once).
  const reminders = await db.reminder.findMany({ where: { doneAt: null, notifiedAt: null, dueAt: { lte: new Date() } }, include: { job: { select: { title: true, company: true } } } });
  for (const r of reminders) {
    await db.$transaction([
      db.notification.create({
        data: { userId: r.userId, kind: "reminder_due", title: r.title, body: r.job ? `${r.job.title}${r.job.company ? `, ${r.job.company}` : ""}` : "", href: r.jobId ? `/opportunities/${r.jobId}` : "/applications" },
      }),
      db.reminder.update({ where: { id: r.id }, data: { notifiedAt: new Date() } }),
    ]);
  }
}

let started = false;

export function startWorker({ concurrency = 2 } = {}) {
  if (started) return;
  started = true;
  log("starting");
  ensureSourceRows(db).catch((e) => log("could not ensure sources", e));

  const loop = async () => {
    for (;;) {
      let job;
      try {
        job = await claimNext();
      } catch (e) {
        log("queue error", (e as Error).message);
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      if (!job) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      try {
        await handle(job);
        await complete(job.id);
      } catch (e) {
        log(`job ${job.type} failed`, (e as Error).message);
        await fail(job.id, friendlyAiError(e), !(e instanceof AiUnavailableError || e instanceof AiRefusalError) && job.type !== "write_application", job.attempts);
      }
    }
  };
  for (let i = 0; i < concurrency; i++) void loop();

  const tick = async () => {
    try {
      await releaseStale();
      await scheduleTick();
    } catch (e) {
      log("scheduler error", (e as Error).message);
    }
  };
  void tick();
  setInterval(tick, 60_000);
}
