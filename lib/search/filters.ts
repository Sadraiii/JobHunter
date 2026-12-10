import type { SearchProfile } from "@prisma/client";
import { estimateCommuteKm, lookupPlace } from "../geo";
import { canonicalUrl, normalise } from "../text";
import type { RawListing } from "../sources/types";

export function dedupeBatch(items: RawListing[]) {
  const seen = new Set<string>();
  const out: RawListing[] = [];
  for (const it of items) {
    const key = canonicalUrl(it.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

function containsWord(haystack: string, needle: string) {
  const n = normalise(needle);
  if (!n) return false;
  return ` ${normalise(haystack)} `.includes(` ${n} `) || normalise(haystack).includes(n);
}

export type FilterResult = { keep: boolean; reason?: string; distanceKm?: number | null };

export function applyFilters(p: SearchProfile, it: RawListing): FilterResult {
  const text = `${it.title}\n${it.company ?? ""}\n${it.description ?? ""}`;
  const neg = p.negativeKeywords.find((k) => containsWord(text, k));
  if (neg) return { keep: false, reason: `contains “${neg}”` };

  const loc = it.location ?? "";
  const distanceKm = p.homeLocation && loc ? estimateCommuteKm(p.homeLocation, loc) : null;
  if (distanceKm != null && p.maxCommuteKm && distanceKm > p.maxCommuteKm && !p.workModes.includes("REMOTE")) {
    return { keep: false, reason: `about ${distanceKm} km away`, distanceKm };
  }
  if (p.locations.length && loc && lookupPlace(loc)) {
    const inList = p.locations.some((l) => containsWord(loc, l) || (estimateCommuteKm(l, loc) ?? 999) <= 15);
    const withinCommute = distanceKm != null && p.maxCommuteKm != null && distanceKm <= p.maxCommuteKm;
    if (!inList && !withinCommute) return { keep: false, reason: `located in ${loc}`, distanceKm };
  }
  return { keep: true, distanceKm };
}

/** Rough pre-ranking so the analysis budget goes to the most promising listings first. */
export function preScore(p: SearchProfile, it: RawListing) {
  const text = `${it.title} ${it.description ?? ""}`;
  let s = 0;
  for (const t of p.titles) if (containsWord(it.title, t)) s += 5;
  for (const k of [...p.keywords, ...p.positiveKeywords]) if (containsWord(text, k)) s += 2;
  for (const i of p.industries) if (containsWord(text, i)) s += 1;
  return s;
}
