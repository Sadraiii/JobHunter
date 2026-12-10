function int(name: string, fallback: number) {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) ? v : fallback;
}
export const RELEVANT = () => int("RELEVANT_THRESHOLD", 55);
export const HIGH_MATCH = () => int("HIGH_MATCH_THRESHOLD", 75);
