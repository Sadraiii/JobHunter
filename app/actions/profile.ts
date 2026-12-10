"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod/v4";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { enqueue } from "@/lib/queue";
import { MAX_UPLOAD_BYTES, deleteStoredFile, storeFile } from "@/lib/documents";
import type { ExtractedProfile } from "@/lib/ai/extractProfile";
import { splitList } from "@/lib/text";

const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const lines = (v: string) => v.split("\n").map((x) => x.replace(/^[•\-\s]+/, "").trim()).filter(Boolean).slice(0, 40);

export async function saveBasics(form: FormData) {
  const user = await requireUser();
  const data = {
    fullName: s(form, "fullName", 120),
    headline: s(form, "headline", 200),
    email: s(form, "email", 200),
    phone: s(form, "phone", 50),
    city: s(form, "city", 100),
    summary: s(form, "summary", 4000),
    strengths: lines(s(form, "strengths", 4000)),
    achievements: lines(s(form, "achievements", 4000)),
    careerPreferences: s(form, "careerPreferences", 3000),
    personalNotes: s(form, "personalNotes", 3000),
    thingsToAvoid: s(form, "thingsToAvoid", 2000),
  };
  await db.userProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  revalidatePath("/profile");
}

// ── Experience / education / courses / skills / languages ──────────────────

export async function saveExperience(form: FormData) {
  const user = await requireUser();
  const id = s(form, "id");
  const data = {
    title: s(form, "title", 200),
    employer: s(form, "employer", 200),
    location: s(form, "location", 100),
    startDate: s(form, "startDate", 20),
    endDate: s(form, "endDate", 20),
    description: s(form, "description", 4000),
    highlights: lines(s(form, "highlights", 4000)),
  };
  if (!data.title || !data.employer) throw new Error("Title and employer are required.");
  if (id) await db.workExperience.updateMany({ where: { id, userId: user.id }, data });
  else await db.workExperience.create({ data: { ...data, userId: user.id } });
  revalidatePath("/profile");
}

export async function saveEducation(form: FormData) {
  const user = await requireUser();
  const id = s(form, "id");
  const data = {
    degree: s(form, "degree", 200),
    institution: s(form, "institution", 200),
    field: s(form, "field", 200),
    startDate: s(form, "startDate", 20),
    endDate: s(form, "endDate", 20),
    description: s(form, "description", 2000),
  };
  if (!data.degree || !data.institution) throw new Error("Degree and institution are required.");
  if (id) await db.education.updateMany({ where: { id, userId: user.id }, data });
  else await db.education.create({ data: { ...data, userId: user.id } });
  revalidatePath("/profile");
}

export async function saveCourse(form: FormData) {
  const user = await requireUser();
  const id = s(form, "id");
  const data = { name: s(form, "name", 200), provider: s(form, "provider", 200), year: s(form, "year", 10), isCertificate: form.get("isCertificate") === "on" };
  if (!data.name) throw new Error("Name is required.");
  if (id) await db.course.updateMany({ where: { id, userId: user.id }, data });
  else await db.course.create({ data: { ...data, userId: user.id } });
  revalidatePath("/profile");
}

const Level = z.enum(["BASIC", "GOOD", "STRONG", "EXPERT"]).catch("GOOD");
const LangLevel = z.enum(["BASIC", "CONVERSATIONAL", "FLUENT", "NATIVE"]).catch("CONVERSATIONAL");

export async function saveSkills(form: FormData) {
  const user = await requireUser();
  const names = splitList(s(form, "names", 2000));
  const category = s(form, "category", 100);
  const level = Level.parse(form.get("level"));
  for (const name of names) {
    await db.skill.upsert({ where: { userId_name: { userId: user.id, name } }, create: { userId: user.id, name, category, level }, update: { category, level } });
  }
  revalidatePath("/profile");
}

export async function saveLanguage(form: FormData) {
  const user = await requireUser();
  const language = s(form, "language", 60);
  if (!language) return;
  const data = { spoken: LangLevel.parse(form.get("spoken")), written: LangLevel.parse(form.get("written")) };
  await db.languageSkill.upsert({ where: { userId_language: { userId: user.id, language } }, create: { userId: user.id, language, ...data }, update: data });
  revalidatePath("/profile");
}

const MODELS = ["workExperience", "education", "course", "skill", "languageSkill"] as const;
export async function deleteProfileItem(kind: (typeof MODELS)[number], id: string) {
  const user = await requireUser();
  if (!MODELS.includes(kind)) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db[kind] as any).deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/profile");
}

// ── Documents ───────────────────────────────────────────────────────────────

export type UploadState = { error?: string; ok?: string } | undefined;

export async function uploadDocument(_: UploadState, form: FormData): Promise<UploadState> {
  const user = await requireUser();
  const file = form.get("file");
  const kind = z.enum(["CV", "PREVIOUS_APPLICATION", "CERTIFICATE", "OTHER"]).catch("OTHER").parse(form.get("kind"));
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF or Word file." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "The file is larger than 10 MB." };
  const buf = Buffer.from(await file.arrayBuffer());
  let stored;
  try {
    stored = await storeFile(buf);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const filename = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 150) || `document.${stored.type}`;
  try {
    const doc = await db.document.create({
      data: { userId: user.id, kind, filename, mimeType: stored.mimeType, sizeBytes: buf.byteLength, sha256: stored.sha256, storageKey: stored.storageKey },
    });
    await enqueue("extract_document", { documentId: doc.id }, user.id);
  } catch (e) {
    await deleteStoredFile(stored.storageKey);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "You've already uploaded this file." };
    throw e;
  }
  revalidatePath("/profile");
  return { ok: kind === "CV" ? "Uploaded. Reading your CV… this takes a minute. You'll be able to review what was found before anything is added to your profile." : "Uploaded." };
}

export async function deleteDocument(id: string) {
  const user = await requireUser();
  const doc = await db.document.findFirst({ where: { id, userId: user.id } });
  if (!doc) return;
  await db.document.delete({ where: { id } });
  await deleteStoredFile(doc.storageKey);
  revalidatePath("/profile");
}

export async function retryExtraction(id: string) {
  const user = await requireUser();
  const doc = await db.document.findFirst({ where: { id, userId: user.id } });
  if (!doc) return;
  await db.document.update({ where: { id }, data: { extractionStatus: "PENDING", extractionError: null } });
  await enqueue("extract_document", { documentId: id }, user.id);
  revalidatePath("/profile");
}

/** Applies the items Samar ticked on the review screen. Nothing is added without her review. */
export async function applyExtraction(docId: string, form: FormData) {
  const user = await requireUser();
  const doc = await db.document.findFirst({ where: { id: docId, userId: user.id } });
  if (!doc?.extractedProfile) throw new Error("Nothing to apply");
  const x = doc.extractedProfile as unknown as ExtractedProfile;
  const picked = (prefix: string) => new Set(form.getAll(prefix).map(String));

  const basics = picked("basic");
  const profileUpdate: Record<string, string | string[]> = {};
  for (const key of ["fullName", "headline", "email", "phone", "city", "summary"] as const) {
    if (basics.has(key) && x[key]) profileUpdate[key] = x[key];
  }
  const existing = await db.userProfile.findUnique({ where: { userId: user.id } });
  const strengths = [...picked("strength")].map(Number).map((i) => x.strengths[i]).filter(Boolean);
  const achievements = [...picked("achievement")].map(Number).map((i) => x.achievements[i]).filter(Boolean);
  if (strengths.length) profileUpdate.strengths = [...new Set([...(existing?.strengths ?? []), ...strengths])];
  if (achievements.length) profileUpdate.achievements = [...new Set([...(existing?.achievements ?? []), ...achievements])];

  await db.$transaction(async (tx) => {
    await tx.userProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...profileUpdate }, update: profileUpdate });
    for (const i of picked("experience")) {
      const e = x.experiences[Number(i)];
      if (e) await tx.workExperience.create({ data: { userId: user.id, ...e, title: e.title.slice(0, 200), employer: e.employer.slice(0, 200) } });
    }
    for (const i of picked("education")) {
      const e = x.educations[Number(i)];
      if (e) await tx.education.create({ data: { userId: user.id, ...e } });
    }
    for (const i of picked("course")) {
      const c = x.courses[Number(i)];
      if (c) await tx.course.create({ data: { userId: user.id, ...c } });
    }
    for (const i of picked("skill")) {
      const sk = x.skills[Number(i)];
      if (sk?.name) await tx.skill.upsert({ where: { userId_name: { userId: user.id, name: sk.name.slice(0, 100) } }, create: { userId: user.id, name: sk.name.slice(0, 100), category: sk.category }, update: {} });
    }
    for (const i of picked("language")) {
      const l = x.languages[Number(i)];
      if (!l?.language) continue;
      const level = l.level === "UNKNOWN" ? "CONVERSATIONAL" : l.level;
      await tx.languageSkill.upsert({ where: { userId_language: { userId: user.id, language: l.language } }, create: { userId: user.id, language: l.language, spoken: level, written: level }, update: {} });
    }
    await tx.document.update({ where: { id: docId }, data: { extractionStatus: "REVIEWED" } });
  });
  revalidatePath("/profile");
  redirect("/profile");
}
