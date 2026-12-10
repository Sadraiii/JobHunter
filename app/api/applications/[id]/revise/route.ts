import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { apiUser } from "@/lib/auth";
import { REVISIONS, reviseApplication } from "@/lib/ai/write";
import { friendlyAiError } from "@/lib/ai/client";

export const maxDuration = 300;

const Body = z.object({
  instruction: z.enum(["custom", "rewrite_selection", ...Object.keys(REVISIONS)] as [string, ...string[]]),
  customInstruction: z.string().max(1000).optional(),
  selection: z.object({ start: z.number().int().min(0), end: z.number().int().min(0) }).optional(),
  currentText: z.string().min(1).max(20_000),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { id } = await params;
  try {
    const text = await reviseApplication({
      userId: user.id,
      applicationId: id,
      instruction: parsed.data.instruction as Parameters<typeof reviseApplication>[0]["instruction"],
      customInstruction: parsed.data.customInstruction,
      selection: parsed.data.selection,
      currentText: parsed.data.currentText,
    });
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: friendlyAiError(e) }, { status: 500 });
  }
}
