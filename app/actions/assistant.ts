"use server";

import * as z from "zod/v4";
import { requireUser } from "@/lib/auth";
import { aiConfigured, aiMissingMessage } from "@/lib/ai/config";
import { friendlyAiError } from "@/lib/ai/client";
import { askAssistant } from "@/lib/ai/assistant";

const History = z
  .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(8000) }))
  .min(1)
  .max(40)
  .refine((h) => h[0].role === "user" && h[h.length - 1].role === "user", "The conversation must start and end with your message.");

export async function sendAssistantMessage(history: unknown): Promise<{ reply?: string; error?: string }> {
  const user = await requireUser();
  if (!aiConfigured()) return { error: aiMissingMessage("The assistant") };
  const parsed = History.safeParse(history);
  if (!parsed.success) return { error: "That message couldn't be sent. Try starting a new conversation." };
  try {
    return { reply: await askAssistant(user.id, parsed.data) };
  } catch (e) {
    console.error("[assistant]", e);
    return { error: friendlyAiError(e) };
  }
}
