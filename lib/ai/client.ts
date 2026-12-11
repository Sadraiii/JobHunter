import Anthropic, { betaRefusalFallbackMiddleware } from "@anthropic-ai/sdk";
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type * as z from "zod/v4";
import { aiConfigured, aiModel, aiProvider, bedrockFallbackModel, bedrockRegion } from "./config";

// All model calls go through here. Credentials (ANTHROPIC_API_KEY, or AWS
// credentials for Bedrock) are read from the server environment and never
// reach the browser. AI_PROVIDER picks the provider; see lib/ai/config.ts.

export class AiUnavailableError extends Error {}
export class AiRefusalError extends Error {}

// Both clients expose the same Messages API; only the beta messages resource is used.
type MessagesClient = Pick<Anthropic, "beta">;

let client: MessagesClient | null = null;
export function getClient(): MessagesClient {
  if (!aiConfigured()) {
    throw new AiUnavailableError("AI features need an Anthropic API key (ANTHROPIC_API_KEY), or AI_PROVIDER=bedrock with AWS credentials (see .env.example).");
  }
  if (client) return client;
  if (aiProvider() === "bedrock") {
    // Bedrock has no server-side fallbacks, so a declined request is retried
    // on the fallback model by the SDK middleware instead.
    client = new AnthropicBedrock({
      awsRegion: bedrockRegion(),
      apiKey: process.env.AWS_BEARER_TOKEN_BEDROCK || null,
      maxRetries: 3,
      timeout: 10 * 60_000,
      middleware: [betaRefusalFallbackMiddleware([{ model: bedrockFallbackModel() }], { betas: [] })],
    }) as unknown as MessagesClient;
  } else {
    client = new Anthropic({ maxRetries: 3, timeout: 10 * 60_000 });
  }
  return client;
}

export const MODEL = () => aiModel();

type Effort = "low" | "medium" | "high" | "xhigh";

// On the Anthropic API, a declined request is retried on a fallback model
// inside the same call (server-side fallbacks, beta). Bedrock uses the
// client middleware above instead.
export const fallback = () =>
  aiProvider() === "anthropic" ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {};

/** One model call that must return JSON matching `schema`. */
export async function structured<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  content: string;
  effort?: Effort;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  const res = await getClient().beta.messages.parse({
    model: MODEL(),
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    ...fallback(),
  });
  if (res.stop_reason === "refusal") throw new AiRefusalError("The AI model declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The AI response was cut off. Please try again.");
  if (res.parsed_output == null) throw new Error("The AI response could not be read. Please try again.");
  return res.parsed_output as z.infer<S>;
}

/** A free-text model call (used for the application letter itself). Streams to avoid timeouts. */
export async function prose(opts: { system: string; content: string; effort?: Effort; maxTokens?: number }): Promise<string> {
  const stream = getClient().beta.messages.stream({
    model: MODEL(),
    max_tokens: opts.maxTokens ?? 32000,
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
    output_config: { effort: opts.effort ?? "high" },
    ...fallback(),
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new AiRefusalError("The AI model declined this request.");
  const text = msg.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!text) throw new Error("The AI returned an empty response. Please try again.");
  return text;
}

/**
 * Wraps untrusted text (job ads, uploaded documents) in a tagged block the
 * system prompts tell the model to treat as data only. Closing tags inside the
 * text are neutralised so the content can't break out of its block.
 */
export function untrusted(tag: string, text: string) {
  const safe = text.replace(new RegExp(`</?\\s*${tag}`, "gi"), (m) => m.replace("<", "‹"));
  return `<${tag}>\n${safe}\n</${tag}>`;
}

export function friendlyAiError(e: unknown): string {
  if (e instanceof AiUnavailableError || e instanceof AiRefusalError) return e.message;
  const bedrock = aiProvider() === "bedrock";
  if (e instanceof Anthropic.AuthenticationError)
    return bedrock ? "AWS rejected the credentials. Sign in again (aws login --profile <profile>) and restart." : "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.PermissionDeniedError && bedrock)
    return "AWS refused the request. Check that Claude model access is enabled in the Amazon Bedrock console for this account and region.";
  if (e instanceof Anthropic.RateLimitError) return "The AI service is rate limiting requests. Try again in a minute.";
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach the AI service. Check the server's internet connection.";
  if (e instanceof Anthropic.APIError) return `The AI service returned an error (${e.status ?? "unknown"}).`;
  if (bedrock && (e as Error)?.name === "CredentialsProviderError")
    return "No AWS credentials found. Set AWS_PROFILE to a signed-in profile (aws login) and restart.";
  return (e as Error)?.message ?? "Unknown error";
}
