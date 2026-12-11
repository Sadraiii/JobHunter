// Which AI provider the app uses, read from the server environment.
// Kept free of SDK imports so pages and actions can check it cheaply.
//
//   AI_PROVIDER=anthropic (default)  Anthropic API, needs ANTHROPIC_API_KEY
//   AI_PROVIDER=bedrock              Amazon Bedrock, uses AWS credentials
//                                    (AWS_PROFILE or the default AWS chain)

export type AiProvider = "anthropic" | "bedrock";

export function aiProvider(): AiProvider {
  return process.env.AI_PROVIDER?.trim().toLowerCase() === "bedrock" ? "bedrock" : "anthropic";
}

/** Model id for the active provider. Bedrock ids carry a region/provider prefix. */
export function aiModel(): string {
  return aiProvider() === "bedrock"
    ? process.env.BEDROCK_MODEL || "eu.anthropic.claude-opus-5-5"
    : process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
}

/** Model a declined request is retried on (Bedrock only; the Anthropic API picks its own). */
export function bedrockFallbackModel(): string {
  return process.env.BEDROCK_FALLBACK_MODEL || "eu.anthropic.claude-opus-4-8";
}

export function bedrockRegion(): string {
  return process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "eu-north-1";
}

/**
 * Whether AI features can be attempted. For Bedrock the AWS credentials are
 * resolved when the first call is made, so a bad profile shows up as an error then.
 */
export function aiConfigured(): boolean {
  return aiProvider() === "bedrock" ? true : Boolean(process.env.ANTHROPIC_API_KEY);
}

/** Short reason shown when AI features are off. */
export function aiMissingMessage(feature: string): string {
  return `${feature} needs AI set up on the server: an Anthropic API key (ANTHROPIC_API_KEY), or AI_PROVIDER=bedrock with AWS credentials.`;
}
