"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

async function ownApp(id: string) {
  const user = await requireUser();
  const app = await db.generatedApplication.findFirst({ where: { id, userId: user.id } });
  if (!app) throw new Error("Application not found");
  return { user, app };
}

export async function saveApplicationText(id: string, content: string) {
  const { app } = await ownApp(id);
  const text = content.replace(/\r\n?/g, "\n").slice(0, 20_000);
  if (text === app.content) return;
  const last = await db.applicationVersion.findFirst({ where: { applicationId: id }, orderBy: { createdAt: "desc" } });
  await db.generatedApplication.update({
    where: { id },
    data: {
      content: text,
      approvedAt: null, // edits need a fresh approval
      // Collapse consecutive manual saves into one history entry.
      versions:
        last?.reason === "manual edit" && Date.now() - last.createdAt.getTime() < 10 * 60_000
          ? { update: { where: { id: last.id }, data: { content: text, createdAt: new Date() } } }
          : { create: { content: text, reason: "manual edit" } },
    },
  });
  revalidatePath(`/applications/${id}`);
}

export async function restoreVersion(appId: string, versionId: string) {
  const { app } = await ownApp(appId);
  const v = await db.applicationVersion.findFirst({ where: { id: versionId, applicationId: app.id } });
  if (!v) return;
  await db.generatedApplication.update({
    where: { id: appId },
    data: { content: v.content, approvedAt: null, versions: { create: { content: v.content, reason: "restored earlier version" } } },
  });
  revalidatePath(`/applications/${appId}`);
}

export async function approveApplication(id: string) {
  const { user, app } = await ownApp(id);
  const job = await db.jobListing.findUnique({ where: { id: app.jobId } });
  await db.$transaction([
    db.generatedApplication.update({ where: { id }, data: { approvedAt: new Date() } }),
    ...(job && ["NEW", "INTERESTED", "APPLICATION_GENERATED"].includes(job.status)
      ? [
          db.jobListing.update({ where: { id: job.id }, data: { status: "READY_TO_APPLY" } }),
          db.jobEvent.create({ data: { userId: user.id, jobId: job.id, type: "status", message: "Application approved. Status: Ready to apply" } }),
        ]
      : []),
  ]);
  revalidatePath(`/applications/${id}`);
  revalidatePath(`/opportunities/${app.jobId}`);
}

export async function markApplied(id: string) {
  const { user, app } = await ownApp(id);
  if (!app.approvedAt) throw new Error("Approve the application first.");
  await db.$transaction([
    db.jobListing.update({ where: { id: app.jobId }, data: { status: "APPLIED" } }),
    db.jobEvent.create({ data: { userId: user.id, jobId: app.jobId, type: "status", message: "Status: Applied" } }),
  ]);
  revalidatePath(`/applications/${id}`);
  revalidatePath(`/opportunities/${app.jobId}`);
  revalidatePath("/applications");
}

export async function deleteApplication(id: string) {
  const { app } = await ownApp(id);
  await db.generatedApplication.delete({ where: { id } });
  revalidatePath(`/opportunities/${app.jobId}`);
  redirect(`/opportunities/${app.jobId}`);
}
