import { Prisma } from "@prisma/client";
import { db } from "./db";

export type JobType = "run_search" | "analyse_job" | "extract_document" | "write_application";

export async function enqueue(type: JobType, payload: Record<string, unknown>, userId?: string, runAt?: Date) {
  return db.backgroundJob.create({ data: { type, payload: payload as Prisma.InputJsonValue, userId, runAt: runAt ?? new Date() } });
}

/** Atomically claims the next due job; safe with several workers running. */
export async function claimNext() {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "BackgroundJob" SET status = 'RUNNING', "lockedAt" = now(), attempts = attempts + 1, "updatedAt" = now()
    WHERE id = (
      SELECT id FROM "BackgroundJob"
      WHERE status = 'PENDING' AND "runAt" <= now()
      ORDER BY "runAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id`;
  if (!rows.length) return null;
  return db.backgroundJob.findUnique({ where: { id: rows[0].id } });
}

export async function complete(id: string) {
  await db.backgroundJob.update({ where: { id }, data: { status: "DONE", lockedAt: null } });
}

export async function fail(id: string, error: string, retry: boolean, attempts: number) {
  await db.backgroundJob.update({
    where: { id },
    data: retry && attempts < 3
      ? { status: "PENDING", lockedAt: null, lastError: error.slice(0, 2000), runAt: new Date(Date.now() + attempts * 60_000) }
      : { status: "FAILED", lockedAt: null, lastError: error.slice(0, 2000) },
  });
}

/** Jobs left RUNNING by a crashed worker are released after 15 minutes. */
export async function releaseStale() {
  await db.backgroundJob.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - 15 * 60_000) } },
    data: { status: "PENDING", lockedAt: null },
  });
  // Searches that were running when the worker died are marked failed.
  await db.searchSession.updateMany({
    where: { status: "RUNNING", startedAt: { lt: new Date(Date.now() - 60 * 60_000) } },
    data: { status: "FAILED", phase: "Stopped unexpectedly", finishedAt: new Date() },
  });
}
