import type { SearchProfile } from "@prisma/client";
import type { JobSourceConnector } from "./types";

// Indeed does not offer a public job-search API (its Publisher API was closed
// to new users), its robots.txt disallows automated access to job pages
// (/viewjob, /m/viewjob, /rss), and it uses bot protection. Jobhunter therefore
// never requests indeed.com itself. Instead it:
//   1. builds search links that open in Samar's own browser, and
//   2. lets her import a job she found there by pasting its link and text.
export const indeed: JobSourceConnector = {
  id: "indeed",
  name: "Indeed",
  homepage: "https://dk.indeed.com",
  accessMethod: "Assisted: open searches in your browser, import jobs you pick",
  automated: false,
  policyNote:
    "Indeed has no public job search API, and its robots.txt disallows automated access to job pages and feeds. Jobhunter never contacts Indeed itself. It opens your searches on Indeed in your browser, and you import the jobs you want by pasting the link and the ad text.",

  browserSearchLinks(p: SearchProfile) {
    const where = p.locations[0] ?? p.homeLocation ?? "";
    const terms = p.titles.length ? p.titles : p.keywords.length ? [p.keywords.join(" ")] : [];
    return terms.slice(0, 8).map((t) => {
      const u = new URL("https://dk.indeed.com/jobs");
      u.searchParams.set("q", t);
      if (where) u.searchParams.set("l", where);
      if (p.maxCommuteKm) u.searchParams.set("radius", String(Math.min(100, p.maxCommuteKm)));
      return { label: `“${t}”${where ? ` near ${where}` : ""} on Indeed`, url: u.toString() };
    });
  },
};
