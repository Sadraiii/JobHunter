"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod/v4";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { enqueue } from "@/lib/queue";
import { nextRun } from "@/lib/schedule";
import { getConnector } from "@/lib/sources/registry";
import { sourceForUrl } from "@/lib/sources/manual";
import { canonicalUrl, cleanText, fingerprint, splitList } from "@/lib/text";
import { estimateCommuteKm } from "@/lib/geo";
import { aiConfigured } from "@/lib/ai/config";

const optInt = (v: FormDataEntryValue | null) => {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const allowed = (vals: string[], ok: readonly string[]) => vals.filter((v) => ok.includes(v));

export async function saveSearchProfile(form: FormData) {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  if (!name) throw new Error("Give the search profile a name.");
  const schedule = z.enum(["OFF", "DAILY", "TWICE_DAILY", "WEEKLY"]).catch("OFF").parse(form.get("schedule"));
  const scheduleHour = Math.min(23, Math.max(0, optInt(form.get("scheduleHour")) ?? 7));
  const data = {
    name,
    titles: splitList(String(form.get("titles") ?? "")),
    keywords: splitList(String(form.get("keywords") ?? "")),
    industries: splitList(String(form.get("industries") ?? "")),
    locations: splitList(String(form.get("locations") ?? "")),
    homeLocation: String(form.get("homeLocation") ?? "").trim().slice(0, 100),
    maxCommuteKm: optInt(form.get("maxCommuteKm")),
    workModes: allowed(form.getAll("workModes").map(String), ["ONSITE", "HYBRID", "REMOTE"]),
    hours: allowed(form.getAll("hours").map(String), ["FULL_TIME", "PART_TIME"]),
    contractTypes: allowed(form.getAll("contractTypes").map(String), ["PERMANENT", "TEMPORARY"]),
    salaryMin: optInt(form.get("salaryMin")),
    experienceLevel: String(form.get("experienceLevel") ?? "").slice(0, 100),
    educationLevel: String(form.get("educationLevel") ?? "").slice(0, 200),
    languages: splitList(String(form.get("languages") ?? "")),
    startDate: String(form.get("startDate") ?? "").slice(0, 100),
    positiveKeywords: splitList(String(form.get("positiveKeywords") ?? "")),
    negativeKeywords: splitList(String(form.get("negativeKeywords") ?? "")),
    sources: allowed(form.getAll("sources").map(String), ["jobindex", "indeed"]),
    autoAnalyse: form.get("autoAnalyse") === "on",
    schedule,
    scheduleHour,
    nextRunAt: nextRun(schedule, scheduleHour),
  };
  if (id) {
    const existing = await db.searchProfile.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new Error("Not found");
    await db.searchProfile.update({ where: { id }, data });
  } else {
    await db.searchProfile.create({ data: { ...data, userId: user.id } });
  }
  revalidatePath("/search");
  redirect("/search");
}

export async function deleteSearchProfile(id: string) {
  const user = await requireUser();
  await db.searchProfile.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/search");
  redirect("/search");
}

export async function startSearch(profileId: string) {
  const user = await requireUser();
  const profile = await db.searchProfile.findFirst({ where: { id: profileId, userId: user.id } });
  if (!profile) throw new Error("Search profile not found");
  const active = await db.searchSession.findFirst({ where: { userId: user.id, searchProfileId: profileId, status: { in: ["QUEUED", "RUNNING"] } } });
  if (active) return { sessionId: active.id };
  const session = await db.searchSession.create({
    data: { userId: user.id, searchProfileId: profileId, profileName: profile.name, trigger: "MANUAL", sources: profile.sources },
  });
  await db.searchEvent.create({ data: { sessionId: session.id, message: `Search started for “${profile.name}”.` } });
  await enqueue("run_search", { sessionId: session.id }, user.id);
  revalidatePath("/search");
  return { sessionId: session.id };
}

export async function stopSearch(sessionId: string) {
  const user = await requireUser();
  const s = await db.searchSession.findFirst({ where: { id: sessionId, userId: user.id } });
  if (!s) return;
  if (s.status === "QUEUED") {
    await db.searchSession.update({ where: { id: s.id }, data: { cancelRequested: true, status: "CANCELLED", phase: "Stopped", finishedAt: new Date() } });
  } else if (s.status === "RUNNING") {
    await db.searchSession.update({ where: { id: s.id }, data: { cancelRequested: true, phase: "Stopping…" } });
    await db.searchEvent.create({ data: { sessionId: s.id, message: "Stop requested. Finishing the current step…", level: "warn" } });
  }
  revalidatePath("/search");
}

export type ImportState = { error?: string; jobId?: string } | undefined;

export async function importJob(_: ImportState, form: FormData): Promise<ImportState> {
  const user = await requireUser();
  const url = String(form.get("url") ?? "").trim();
  let title = String(form.get("title") ?? "").trim().slice(0, 300);
  const company = String(form.get("company") ?? "").trim().slice(0, 200);
  const location = String(form.get("location") ?? "").trim().slice(0, 200);
  let text = cleanText(String(form.get("text") ?? ""));
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error();
  } catch {
    return { error: "Paste the full link to the job ad (starting with https://)." };
  }
  const sourceId = sourceForUrl(url);
  let fetchedFrom = text ? "pasted" : url;
  let complete = text.length > 300;
  if (!text) {
    if (sourceId === "indeed") {
      return { error: "Indeed doesn't allow automated access, so Jobhunter can't read the ad itself. Open it, copy the job description, and paste it into the text box." };
    }
    try {
      const full = await getConnector(sourceId === "jobindex" ? "jobindex" : "manual")!.fetchFullText!(url);
      if (!full) return { error: "Couldn't find the ad text on that page. Please paste it into the text box." };
      text = cleanText(full.text);
      fetchedFrom = full.finalUrl;
      complete = true;
    } catch (e) {
      return { error: `Couldn't read that page (${(e as Error).message}). Please paste the ad text into the text box.` };
    }
  }
  if (!title) {
    title = text.split("\n").find((l) => l.trim().length > 3)?.trim().slice(0, 200) ?? "Untitled job";
  }
  const canon = canonicalUrl(url);
  const fp = fingerprint(title, company, location);
  const existing = await db.jobListing.findFirst({ where: { userId: user.id, OR: [{ canonicalUrl: canon }, { fingerprint: fp }] } });
  if (existing) return { error: "You already have this job.", jobId: existing.id };
  const prefs = await db.searchProfile.findFirst({ where: { userId: user.id, homeLocation: { not: "" } }, orderBy: { updatedAt: "desc" } });
  const job = await db.jobListing.create({
    data: {
      userId: user.id,
      sourceId,
      url,
      canonicalUrl: canon,
      fingerprint: fp,
      title,
      company,
      location,
      distanceKm: prefs && location ? estimateCommuteKm(prefs.homeLocation, location) : null,
      status: "INTERESTED",
      isSaved: true,
      description: { create: { text, isComplete: complete, fetchedFrom } },
      events: { create: { userId: user.id, type: "discovered", message: "Added by you" } },
    },
  });
  if (aiConfigured()) {
    await db.jobListing.update({ where: { id: job.id }, data: { analysisState: "queued" } });
    await enqueue("analyse_job", { jobId: job.id, userId: user.id }, user.id);
  }
  revalidatePath("/opportunities");
  return { jobId: job.id };
}
