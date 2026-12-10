import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { db } from "@/lib/db";

// Status of a background task (e.g. writing an application).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await params;
  const t = await db.backgroundJob.findFirst({ where: { id, userId: user.id }, select: { status: true, lastError: true, result: true, createdAt: true, attempts: true } });
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(t, { headers: { "Cache-Control": "no-store" } });
}
