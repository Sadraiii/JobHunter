import { afterEach, describe, expect, it, vi } from "vitest";
import { parseJobindexRss, feedUrl, jobindexQueries } from "../lib/sources/jobindex";
import { indeed } from "../lib/sources/indeed";
import { sourceForUrl } from "../lib/sources/manual";
import { applyFilters, dedupeBatch } from "../lib/search/filters";
import type { SearchProfile } from "@prisma/client";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Jobindex</title>
<item>
  <title>Administrativ medarbejder</title>
  <link>https://www.jobindex.dk/jobannonce/h1234567/administrativ-medarbejder?utm_source=rss</link>
  <description>&lt;b&gt;Region Hovedstaden&lt;/b&gt;&lt;br&gt;2400 København NV&lt;br&gt;Vi søger en struktureret kollega&lt;script&gt;x&lt;/script&gt;</description>
  <pubDate>Tue, 08 Dec 2026 09:00:00 +0100</pubDate>
  <guid>h1234567</guid>
</item>
<item>
  <title>Receptionist - Hotel Nord</title>
  <link>https://www.jobindex.dk/c?t=h7654321</link>
  <description>Frederiksberg. Morgenvagter.</description>
</item>
</channel></rss>`;

const profile = (p: Partial<SearchProfile> = {}) =>
  ({ titles: ["Receptionist"], keywords: [], industries: [], locations: [], homeLocation: "", maxCommuteKm: null, workModes: [], positiveKeywords: [], negativeKeywords: [], ...p }) as SearchProfile;

describe("Jobindex connector", () => {
  it("parses RSS items into listings", () => {
    const items = parseJobindexRss(RSS);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ sourceId: "jobindex", title: "Administrativ medarbejder", company: "Region Hovedstaden", location: "2400 København NV", externalId: "h1234567" });
    expect(items[0].postedAt?.toISOString()).toBe("2026-12-08T08:00:00.000Z");
    expect(items[0].description).not.toContain("<");
    expect(items[1]).toMatchObject({ title: "Receptionist", company: "Hotel Nord" });
  });

  it("builds one feed query per job title", () => {
    expect(jobindexQueries(profile({ titles: ["Receptionist", "HR-assistent", "Receptionist"] }))).toEqual(["Receptionist", "HR-assistent"]);
    expect(feedUrl("HR-assistent")).toBe("https://www.jobindex.dk/jobsoegning.rss?q=HR-assistent");
  });
});

describe("Indeed (assisted)", () => {
  it("never searches automatically and only builds browser links", () => {
    expect(indeed.automated).toBe(false);
    expect(indeed.search).toBeUndefined();
    expect(indeed.fetchFullText).toBeUndefined();
    const links = indeed.browserSearchLinks!(profile({ titles: ["Receptionist"], locations: ["København"], maxCommuteKm: 20 }));
    expect(links[0].url).toBe("https://dk.indeed.com/jobs?q=Receptionist&l=K%C3%B8benhavn&radius=20");
  });
  it("recognises Indeed links so they are never fetched", () => {
    expect(sourceForUrl("https://dk.indeed.com/viewjob?jk=abc")).toBe("indeed");
    expect(sourceForUrl("https://www.jobindex.dk/jobannonce/h1")).toBe("jobindex");
    expect(sourceForUrl("https://firma.dk/job")).toBe("manual");
  });
});

describe("filters", () => {
  it("removes duplicates within a batch by canonical URL", () => {
    const items = parseJobindexRss(RSS);
    expect(dedupeBatch([...items, { ...items[0], url: items[0].url.replace("utm_source=rss", "utm_source=mail") }])).toHaveLength(2);
  });
  it("drops listings with negative keywords", () => {
    const r = applyFilters(profile({ negativeKeywords: ["provision"] }), { sourceId: "x", url: "u", title: "Sælger", description: "Høj provision" });
    expect(r.keep).toBe(false);
  });
  it("drops listings beyond the commute limit, keeps unknown locations", () => {
    const p = profile({ homeLocation: "Valby", maxCommuteKm: 25 });
    expect(applyFilters(p, { sourceId: "x", url: "u", title: "t", location: "8000 Aarhus C" }).keep).toBe(false);
    expect(applyFilters(p, { sourceId: "x", url: "u", title: "t", location: "2000 Frederiksberg" }).keep).toBe(true);
    expect(applyFilters(p, { sourceId: "x", url: "u", title: "t", location: "" }).keep).toBe(true);
  });
});

describe("polite HTTP client", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("refuses URLs that robots.txt disallows, without requesting them", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /private\n", { status: 200 });
      return new Response("<html>ok</html>", { status: 200 });
    });
    const { politeFetch, BlockedError } = await import("../lib/sources/http");
    await expect(politeFetch("https://robots-test.example/private/job")).rejects.toBeInstanceOf(BlockedError);
    expect(calls).toEqual(["https://robots-test.example/robots.txt"]);
  });
  it("reports 403 responses as blocked instead of retrying around them", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url.endsWith("/robots.txt") ? new Response("", { status: 404 }) : new Response("no", { status: 403 })));
    const { politeFetch, BlockedError } = await import("../lib/sources/http");
    await expect(politeFetch("https://blocked-test.example/job")).rejects.toBeInstanceOf(BlockedError);
  });
});
