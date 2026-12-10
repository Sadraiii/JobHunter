import type { ScheduleFrequency } from "@prisma/client";

// Computes the next run time for a schedule in the app's time zone.
function zonedParts(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute };
}

/** Returns the UTC instant at which the wall clock in tz shows y-m-d h:00. */
function fromZoned(y: number, m: number, d: number, h: number, tz: string) {
  const target = Date.UTC(y, m - 1, d, h, 0);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(guess), tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    guess += target - shown;
  }
  return new Date(guess);
}

export function nextRun(
  freq: ScheduleFrequency,
  hour: number,
  from = new Date(),
  opts: { justRan?: boolean; tz?: string } = {},
): Date | null {
  if (freq === "OFF") return null;
  const tz = opts.tz ?? process.env.APP_TIMEZONE ?? "Europe/Copenhagen";
  const hours = freq === "TWICE_DAILY" ? [hour % 24, (hour + 12) % 24].sort((a, b) => a - b) : [hour % 24];
  // A weekly search that just ran waits six days before looking for the next slot.
  const start = freq === "WEEKLY" && opts.justRan ? new Date(from.getTime() + 6 * 86400_000) : from;
  const now = zonedParts(start, tz);
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    const base = new Date(Date.UTC(now.y, now.m - 1, now.d + dayOffset));
    for (const h of hours) {
      const candidate = fromZoned(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), h, tz);
      if (candidate.getTime() > start.getTime() + 60_000) return candidate;
    }
  }
  return new Date(start.getTime() + 86400_000);
}
