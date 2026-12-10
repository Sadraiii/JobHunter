// Polite HTTP client for job sources.
// - Every request is checked against the host's robots.txt first.
// - Requests to the same host are spaced out (default 3 s).
// - The User-Agent identifies the tool and a contact address.
// - No CAPTCHA solving, no login, no header spoofing. A 403/429 or a
//   challenge page is reported as "blocked" and the source is skipped.
import robotsParser from "robots-parser";

export const USER_AGENT = `JobhunterPersonalAssistant/1.0 (personal job search tool; +${process.env.APP_URL ?? "local"}; contact: ${process.env.CRAWLER_CONTACT || "n/a"})`;
const ROBOTS_AGENT = "JobhunterPersonalAssistant";

const MIN_INTERVAL_MS = 3000;
const lastRequestAt = new Map<string, number>();
const robotsCache = new Map<string, { at: number; robots: ReturnType<typeof robotsParser> | null; error?: string }>();

export class BlockedError extends Error {
  constructor(message: string, public readonly reason: "robots" | "http" | "challenge" | "policy") {
    super(message);
  }
}

async function wait(host: string) {
  const last = lastRequestAt.get(host) ?? 0;
  const delta = Date.now() - last;
  if (delta < MIN_INTERVAL_MS) await new Promise((r) => setTimeout(r, MIN_INTERVAL_MS - delta));
  lastRequestAt.set(host, Date.now());
}

async function getRobots(origin: string) {
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached;
  const robotsUrl = `${origin}/robots.txt`;
  try {
    await wait(new URL(origin).host);
    const res = await fetch(robotsUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15_000), redirect: "follow" });
    let entry;
    if (res.status >= 400 && res.status < 500) {
      // RFC 9309: a 4xx robots.txt means no restrictions.
      entry = { at: Date.now(), robots: robotsParser(robotsUrl, "") };
    } else if (!res.ok) {
      // 5xx: treat as full disallow until it can be read.
      entry = { at: Date.now(), robots: null, error: `robots.txt returned HTTP ${res.status}` };
    } else {
      entry = { at: Date.now(), robots: robotsParser(robotsUrl, await res.text()) };
    }
    robotsCache.set(origin, entry);
    return entry;
  } catch (e) {
    const entry = { at: Date.now() - 6 * 3600_000 + 300_000, robots: null, error: `robots.txt unreachable: ${(e as Error).message}` };
    robotsCache.set(origin, entry);
    return entry;
  }
}

export async function robotsAllows(url: string): Promise<{ allowed: boolean; reason?: string }> {
  const u = new URL(url);
  const { robots, error } = await getRobots(u.origin);
  if (!robots) return { allowed: false, reason: error ?? "robots.txt could not be read" };
  const allowed = robots.isAllowed(url, ROBOTS_AGENT);
  return allowed === false ? { allowed: false, reason: `robots.txt disallows ${u.pathname}` } : { allowed: true };
}

export async function politeFetch(url: string, opts: { accept?: string; maxBytes?: number } = {}) {
  const check = await robotsAllows(url);
  if (!check.allowed) throw new BlockedError(check.reason ?? "Disallowed by robots.txt", "robots");
  const u = new URL(url);
  await wait(u.host);
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: opts.accept ?? "text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5", "Accept-Language": "da,en;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 403 || res.status === 429 || res.status === 401) {
    throw new BlockedError(`${u.host} answered HTTP ${res.status}; the source is not accepting automated requests right now`, "http");
  }
  if (!res.ok) throw new Error(`${u.host} answered HTTP ${res.status}`);
  // If we were redirected to another host, that host's robots.txt must allow it too.
  if (res.url && new URL(res.url).host !== u.host) {
    const again = await robotsAllows(res.url);
    if (!again.allowed) throw new BlockedError(again.reason ?? "Disallowed by robots.txt", "robots");
  }
  const max = opts.maxBytes ?? 3_000_000;
  const buf = await res.arrayBuffer();
  const text = new TextDecoder("utf-8").decode(buf.byteLength > max ? buf.slice(0, max) : buf);
  if (/captcha|cf-chl|challenge-platform|are you a robot|verify you are human/i.test(text.slice(0, 20_000)) && text.length < 60_000) {
    throw new BlockedError(`${u.host} showed a bot check; Jobhunter does not try to get past these`, "challenge");
  }
  return { text, finalUrl: res.url || url, contentType: res.headers.get("content-type") ?? "" };
}
