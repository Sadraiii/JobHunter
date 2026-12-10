// Central, typed access to configuration. Read on the server/worker only;
// none of these values are ever sent to the browser.

function int(name: string, fallback: number) {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) ? v : fallback;
}

export const env = {
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  timezone: process.env.APP_TIMEZONE ?? "Europe/Copenhagen",
  storageDir: process.env.STORAGE_DIR ?? "./storage",
  allowSignup: (process.env.ALLOW_SIGNUP ?? "true") !== "false",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
  maxAnalysesPerRun: int("MAX_ANALYSES_PER_RUN", 25),
  relevantThreshold: int("RELEVANT_THRESHOLD", 55),
  highMatchThreshold: int("HIGH_MATCH_THRESHOLD", 75),
  crawlerContact: process.env.CRAWLER_CONTACT ?? "",
};
