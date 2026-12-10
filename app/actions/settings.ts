"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { deleteStoredFile } from "@/lib/documents";

export async function markNotificationsRead() {
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

export async function deleteDemoData() {
  const user = await requireUser();
  await db.jobListing.deleteMany({ where: { userId: user.id, isDemo: true } });
  revalidatePath("/", "layout");
}

export async function deleteAllJobs(form: FormData) {
  const user = await requireUser();
  if (form.get("confirm") !== "DELETE") throw new Error("Type DELETE to confirm.");
  await db.$transaction([
    db.jobListing.deleteMany({ where: { userId: user.id } }),
    db.searchSession.deleteMany({ where: { userId: user.id } }),
    db.notification.deleteMany({ where: { userId: user.id } }),
  ]);
  revalidatePath("/", "layout");
}

export async function deleteAccount(form: FormData) {
  const user = await requireUser();
  if (form.get("confirm") !== "DELETE MY ACCOUNT") throw new Error("Type DELETE MY ACCOUNT to confirm.");
  const docs = await db.document.findMany({ where: { userId: user.id }, select: { storageKey: true } });
  await db.user.delete({ where: { id: user.id } }); // cascades to every user-owned table
  for (const d of docs) await deleteStoredFile(d.storageKey);
  await destroySession().catch(() => undefined);
  redirect("/login");
}

export type PwState = { error?: string; ok?: boolean } | undefined;
export async function changePassword(_: PwState, form: FormData): Promise<PwState> {
  const user = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 10) return { error: "Use at least 10 characters." };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(current, row.passwordHash))) return { error: "Your current password isn't right." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  return { ok: true };
}
