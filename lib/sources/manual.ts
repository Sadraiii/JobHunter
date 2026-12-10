import { htmlToText } from "../text";
import { politeFetch } from "./http";
import type { JobSourceConnector } from "./types";

// Jobs Samar adds herself: a link to any job ad, plus (optionally) the ad text.
// If she gives only a link, Jobhunter fetches the page once, if that site's
// robots.txt allows it. Indeed links are never fetched (see indeed.ts).
export const manual: JobSourceConnector = {
  id: "manual",
  name: "Added by you",
  homepage: "",
  accessMethod: "Pasted link and text",
  automated: false,
  policyNote: "Jobs you add yourself from any site. If you paste only a link, Jobhunter fetches that page once, if the site's robots.txt allows it.",
  async fetchFullText(url) {
    const { text, finalUrl } = await politeFetch(url);
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text)?.[1];
    const body = /<main[\s\S]*?>([\s\S]*?)<\/main>/i.exec(text)?.[1] ?? /<body[\s\S]*?>([\s\S]*?)<\/body>/i.exec(text)?.[1] ?? text;
    const plain = htmlToText(body, 25_000);
    return plain.length > 200 ? { text: (title ? htmlToText(title, 300) + "\n\n" : "") + plain, finalUrl } : null;
  },
};

export function sourceForUrl(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (/(^|\.)indeed\.[a-z.]+$/.test(host)) return "indeed";
    if (/(^|\.)jobindex\.dk$/.test(host)) return "jobindex";
  } catch {}
  return "manual";
}
