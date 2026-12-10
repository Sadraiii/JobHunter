import type { JobStatus } from "@prisma/client";

export const STATUS_LABELS: Record<JobStatus, string> = {
  NEW: "New opportunity",
  INTERESTED: "Interested",
  APPLICATION_GENERATED: "Application generated",
  READY_TO_APPLY: "Ready to apply",
  APPLIED: "Applied",
  INTERVIEW: "Interview",
  REJECTED: "Rejected",
  FOLLOW_UP: "Follow-up required",
  OFFER: "Offer received",
};

export const STATUS_ORDER: JobStatus[] = ["NEW", "INTERESTED", "APPLICATION_GENERATED", "READY_TO_APPLY", "APPLIED", "FOLLOW_UP", "INTERVIEW", "OFFER", "REJECTED"];

export const STATUS_TONE: Record<JobStatus, "neutral" | "accent" | "amber" | "rust" | "slate"> = {
  NEW: "neutral",
  INTERESTED: "slate",
  APPLICATION_GENERATED: "slate",
  READY_TO_APPLY: "accent",
  APPLIED: "accent",
  INTERVIEW: "accent",
  REJECTED: "rust",
  FOLLOW_UP: "amber",
  OFFER: "accent",
};

export const SOURCE_LABELS: Record<string, string> = { jobindex: "Jobindex", indeed: "Indeed", manual: "Added by you", demo: "Demo" };

export const WORK_MODES = [
  ["ONSITE", "On-site"],
  ["HYBRID", "Hybrid"],
  ["REMOTE", "Remote"],
] as const;
export const HOURS = [
  ["FULL_TIME", "Full-time"],
  ["PART_TIME", "Part-time"],
] as const;
export const CONTRACTS = [
  ["PERMANENT", "Permanent"],
  ["TEMPORARY", "Temporary"],
] as const;

const tz = () => process.env.APP_TIMEZONE ?? "Europe/Copenhagen";

export function fmtDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: tz() }).format(new Date(d));
}

export function relTime(d: Date | string | null | undefined) {
  if (!d) return "";
  const diff = Date.now() - new Date(d).getTime();
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60000);
  const future = diff < 0;
  const fmt = (n: number, unit: string) => (future ? `in ${n} ${unit}${n === 1 ? "" : "s"}` : `${n} ${unit}${n === 1 ? "" : "s"} ago`);
  if (m < 1) return future ? "in a moment" : "just now";
  if (m < 60) return fmt(m, "minute");
  const h = Math.round(m / 60);
  if (h < 24) return fmt(h, "hour");
  const days = Math.round(h / 24);
  if (days < 30) return fmt(days, "day");
  return fmtDate(d);
}
