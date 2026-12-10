import { XMLParser } from "fast-xml-parser";
import type { SearchProfile } from "@prisma/client";
import { htmlToText, decodeEntities } from "../text";
import { lookupPlace } from "../geo";
import { BlockedError, politeFetch } from "./http";
import type { JobSourceConnector, RawListing } from "./types";

// Jobindex publishes RSS feeds for any search ("RSS hos Jobindex"), meant for
// people to subscribe to their own searches. We read those feeds at a low rate,
// with robots.txt checked before every request (see http.ts). If Jobindex's
// robots.txt or responses disallow it, the search reports the source as
// blocked instead of trying another way in.
const FEED = "https://www.jobindex.dk/jobsoegning.rss";

export function jobindexQueries(p: SearchProfile): string[] {
  const titles = p.titles.length ? p.titles : [];
  const extra = p.keywords.slice(0, 2).join(" ");
  const qs = titles.length ? titles.map((t) => t.trim()) : extra ? [extra] : [];
  return [...new Set(qs.filter(Boolean))].slice(0, 8);
}

// The feed accepts the search page's query parameters (q, geoareaid, jobage,
// page) and returns 20 items per page.
export const PAGES_PER_QUERY = 2;

export function feedUrl(query: string, page = 1) {
  const u = new URL(FEED);
  u.searchParams.set("q", query);
  if (page > 1) u.searchParams.set("page", String(page));
  return u.toString();
}

const parser = new XMLParser({ ignoreAttributes: true, processEntities: true, trimValues: true });

export function parseJobindexRss(xml: string): RawListing[] {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel ?? doc?.["rdf:RDF"] ?? {};
  const raw = channel.item ?? [];
  const items: unknown[] = Array.isArray(raw) ? raw : [raw];
  const out: RawListing[] = [];
  for (const it of items as Record<string, unknown>[]) {
    const link = String(it.link ?? "").trim();
    const titleRaw = decodeEntities(String(it.title ?? "")).trim();
    if (!link || !titleRaw) continue;
    const descHtml = String(it.description ?? "");
    const descText = htmlToText(descHtml, 8000);
    // Jobindex feeds typically put the employer in bold at the top of the description.
    const bold = /<(?:b|strong)[^>]*>([\s\S]*?)<\/(?:b|strong)>/i.exec(descHtml)?.[1];
    let company = bold ? htmlToText(bold, 200) : "";
    let title = titleRaw;
    // Some feeds use "Title - Company" as the item title.
    if (!company && / - /.test(titleRaw)) {
      const i = titleRaw.lastIndexOf(" - ");
      company = titleRaw.slice(i + 3);
      title = titleRaw.slice(0, i);
    }
    const firstLines = descText.split("\n").slice(0, 4);
    let location = "";
    for (const line of firstLines) {
      const m = /\b(\d{4})\s+([A-ZÆØÅ][A-Za-zæøåÆØÅ .-]{1,30})/.exec(line);
      if (m) {
        location = `${m[1]} ${m[2].trim()}`;
        break;
      }
    }
    if (!location) {
      const place = firstLines.flatMap((l) => l.split(/[,.]/)).map((s) => s.trim()).find((s) => s.length < 40 && lookupPlace(s));
      location = place ?? "";
    }
    const pub = it.pubDate ? new Date(String(it.pubDate)) : undefined;
    const guid = typeof it.guid === "string" ? it.guid : undefined;
    out.push({
      sourceId: "jobindex",
      externalId: guid ?? /vis-job\/([\w-]+)/.exec(link)?.[1] ?? /(h\d{5,})/.exec(link)?.[1],
      url: link,
      title,
      company,
      location,
      postedAt: pub && !Number.isNaN(pub.getTime()) ? pub : undefined,
      description: descText,
      descriptionIsComplete: false,
    });
  }
  return out;
}

export const jobindex: JobSourceConnector = {
  id: "jobindex",
  name: "Jobindex",
  homepage: "https://www.jobindex.dk",
  accessMethod: "Public RSS search feeds",
  automated: true,
  policyNote:
    "Jobindex offers RSS feeds for searches. Jobhunter reads those feeds slowly (one request every few seconds), identifies itself, and checks robots.txt before every request. If Jobindex disallows a request, the search reports it and skips the source rather than working around it.",

  async search(profile, ctx) {
    const queries = jobindexQueries(profile);
    if (!queries.length) {
      await ctx.log("No job titles or keywords in this profile, so there is nothing to search Jobindex for.", "warn");
      return [];
    }
    const all: RawListing[] = [];
    for (const q of queries) {
      if (await ctx.isCancelled()) break;
      await ctx.log(`Searching Jobindex for “${q}”…`);
      try {
        let count = 0;
        for (let page = 1; page <= PAGES_PER_QUERY; page++) {
          const { text } = await politeFetch(feedUrl(q, page), { accept: "application/rss+xml,application/xml;q=0.9,*/*;q=0.5" });
          if (!/<rss|<rdf:RDF|<channel/i.test(text.slice(0, 2000))) {
            throw new Error("Jobindex did not return an RSS feed (the response was not RSS)");
          }
          const items = parseJobindexRss(text);
          count += items.length;
          all.push(...items);
          if (items.length < 20 || (await ctx.isCancelled())) break; // a short page is the last one
        }
        await ctx.log(`Found ${count} listing${count === 1 ? "" : "s"} for “${q}”.`);
      } catch (e) {
        if (e instanceof BlockedError) {
          await ctx.log(`Jobindex unavailable: ${e.message}`, "error");
          throw e; // the whole source is blocked; stop asking
        }
        await ctx.log(`Jobindex search for “${q}” failed: ${(e as Error).message}`, "error");
      }
    }
    return all;
  },

  async fetchFullText(url) {
    const { text, finalUrl } = await politeFetch(url);
    // Prefer the main ad body when we can find it.
    const main =
      /<div[^>]+class="[^"]*(?:jobtext|job-text|jix_robotjob|PaidJob|jobad)[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i.exec(text)?.[1] ??
      /<main[\s\S]*?>([\s\S]*?)<\/main>/i.exec(text)?.[1] ??
      /<article[\s\S]*?>([\s\S]*?)<\/article>/i.exec(text)?.[1] ??
      /<body[\s\S]*?>([\s\S]*?)<\/body>/i.exec(text)?.[1] ??
      text;
    const plain = htmlToText(main, 25_000);
    return plain.length > 200 ? { text: plain, finalUrl } : null;
  },

  browserSearchLinks(p) {
    return jobindexQueries(p).map((q) => ({ label: `“${q}” on Jobindex`, url: `https://www.jobindex.dk/jobsoegning?q=${encodeURIComponent(q)}` }));
  },
};
