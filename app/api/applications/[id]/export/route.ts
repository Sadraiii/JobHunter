import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { letterToDocx, letterToPdf } from "@/lib/export/letter";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await params;
  const format = new URL(req.url).searchParams.get("format") === "docx" ? "docx" : "pdf";
  const app = await db.generatedApplication.findFirst({ where: { id, userId: user.id }, include: { job: true } });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const profile = await db.userProfile.findUnique({ where: { userId: user.id } });
  const input = {
    senderName: profile?.fullName || user.name,
    senderLines: [profile?.email, profile?.phone, profile?.city].filter(Boolean) as string[],
    recipient: app.job.company,
    jobTitle: app.job.title,
    body: app.content,
  };
  const safe = `Ansoegning - ${app.job.title} - ${app.job.company}`.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 100);
  const buf = format === "docx" ? await letterToDocx(input) : await letterToPdf(input);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": format === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      "Content-Disposition": `attachment; filename="${safe.replace(/[^\x20-\x7e]/g, "_")}.${format}"; filename*=UTF-8''${encodeURIComponent(safe)}.${format}`,
      "Cache-Control": "no-store",
    },
  });
}
