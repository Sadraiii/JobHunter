"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import type { JobStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { enqueue } from "@/lib/queue";
import { STATUS_LABELS } from "@/lib/labels";
import { STYLES } from "@/lib/ai/writingRules";

async function ownJob(jobId: string) {
  const user = await requireUser();
  const job = await db.jobListing.findFirst({ where: { id: jobId, userId: user.id } });
  if (!job) throw new Error("Job not found");
  return { user, job };
}

function refresh(jobId: string) {
  revalidatePath(`/opportunities/${jobId}`);
  revalidatePath("/opportunities");
  revalidatePath("/applications");
  revalidatePath("/");
}

const StatusEnum = z.enum(Object.keys(STATUS_LABELS) as [JobStatus, ...JobStatus[]]);

export async function setJobStatus(jobId: string, status: string) {
  const { user, job } = await ownJob(jobId);
  const s = StatusEnum.parse(status);
  if (s === job.status) return;
  await db.$transaction([
    db.jobListing.update({ where: { id: jobId }, data: { status: s, isDismissed: false } }),
    db.jobEvent.create({ data: { userId: user.id, jobId, type: "status", message: `Status: ${STATUS_LABELS[s]}` } }),
  ]);
  refresh(jobId);
}

export async function toggleSaved(jobId: string) {
  const { user, job } = await ownJob(jobId);
  await db.$transaction([
    db.jobListing.update({ where: { id: jobId }, data: { isSaved: !job.isSaved, isDismissed: false } }),
    db.jobEvent.create({ data: { userId: user.id, jobId, type: "saved", message: job.isSaved ? "Removed from saved" : "Saved" } }),
  ]);
  refresh(jobId);
}

export async function setDismissed(jobId: string, dismissed: boolean) {
  const { user } = await ownJob(jobId);
  await db.$transaction([
    db.jobListing.update({ where: { id: jobId }, data: { isDismissed: dismissed } }),
    db.jobEvent.create({ data: { userId: user.id, jobId, type: "dismissed", message: dismissed ? "Dismissed" : "Restored" } }),
  ]);
  refresh(jobId);
}

export async function requestAnalysis(jobId: string) {
  const { user } = await ownJob(jobId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Analysis needs an Anthropic API key on the server (ANTHROPIC_API_KEY)." };
  await db.jobListing.update({ where: { id: jobId }, data: { analysisState: "queued" } });
  await enqueue("analyse_job", { jobId, userId: user.id }, user.id);
  refresh(jobId);
  return {};
}

export async function updateJobText(jobId: string, form: FormData) {
  await ownJob(jobId);
  const text = String(form.get("text") ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 40_000);
  if (text.length < 50) throw new Error("Paste the full job ad text.");
  await db.jobDescription.upsert({
    where: { jobId },
    create: { jobId, text, isComplete: true, fetchedFrom: "pasted" },
    update: { text, isComplete: true, fetchedFrom: "pasted", fetchedAt: new Date() },
  });
  refresh(jobId);
}

export async function addNote(jobId: string, form: FormData) {
  const { user } = await ownJob(jobId);
  const body = String(form.get("body") ?? "").trim().slice(0, 5000);
  if (!body) return;
  await db.$transaction([
    db.note.create({ data: { userId: user.id, jobId, body } }),
    db.jobEvent.create({ data: { userId: user.id, jobId, type: "note", message: "Note added" } }),
  ]);
  refresh(jobId);
}

export async function deleteNote(noteId: string) {
  const user = await requireUser();
  const note = await db.note.findFirst({ where: { id: noteId, userId: user.id } });
  if (!note) return;
  await db.note.delete({ where: { id: noteId } });
  refresh(note.jobId);
}

export async function addReminder(form: FormData) {
  const user = await requireUser();
  const jobId = String(form.get("jobId") ?? "") || null;
  if (jobId) await ownJob(jobId);
  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  const due = String(form.get("dueAt") ?? "");
  if (!title || !due) return;
  // <input type="datetime-local"> has no zone; interpret it in the app's time zone.
  const dueAt = zonedLocalToUtc(due);
  await db.reminder.create({ data: { userId: user.id, jobId, title, dueAt } });
  if (jobId) await db.jobEvent.create({ data: { userId: user.id, jobId, type: "reminder", message: `Reminder set: ${title}` } });
  if (jobId) refresh(jobId);
  revalidatePath("/applications");
}

function zonedLocalToUtc(local: string) {
  const tz = process.env.APP_TIMEZONE ?? "Europe/Copenhagen";
  const [d, t = "09:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = t.split(":").map(Number);
  const target = Date.UTC(y, m - 1, day, h, min);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
        .formatToParts(new Date(guess))
        .map((x) => [x.type, x.value]),
    );
    guess += target - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  }
  return new Date(guess);
}

export async function completeReminder(id: string, done: boolean) {
  const user = await requireUser();
  const r = await db.reminder.findFirst({ where: { id, userId: user.id } });
  if (!r) return;
  await db.reminder.update({ where: { id }, data: { doneAt: done ? new Date() : null } });
  if (r.jobId) refresh(r.jobId);
  revalidatePath("/applications");
  revalidatePath("/");
}

export async function deleteReminder(id: string) {
  const user = await requireUser();
  const r = await db.reminder.findFirst({ where: { id, userId: user.id } });
  if (!r) return;
  await db.reminder.delete({ where: { id } });
  if (r.jobId) refresh(r.jobId);
  revalidatePath("/applications");
}

export async function generateApplication(jobId: string, form: FormData) {
  const { user } = await ownJob(jobId);
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Writing applications needs an Anthropic API key on the server (ANTHROPIC_API_KEY)." };
  const style = z.enum(Object.keys(STYLES) as [keyof typeof STYLES]).catch("WARM").parse(form.get("style"));
  const customStyle = String(form.get("customStyle") ?? "").slice(0, 1000);
  const extraNotes = String(form.get("extraNotes") ?? "").slice(0, 3000);
  const running = await db.backgroundJob.findFirst({
    where: { type: "write_application", userId: user.id, status: { in: ["PENDING", "RUNNING"] }, payload: { path: ["jobId"], equals: jobId } },
  });
  if (running) return { taskId: running.id };
  const task = await enqueue("write_application", { userId: user.id, jobId, style, customStyle, extraNotes }, user.id);
  return { taskId: task.id };
}
