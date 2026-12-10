// `npm run check:sources` — verifies, from this machine, whether each job
// source can be used: reads robots.txt, then tries one small feed request.
import { robotsAllows, politeFetch, USER_AGENT } from "../lib/sources/http";
import { feedUrl, parseJobindexRss } from "../lib/sources/jobindex";

async function main() {
  console.log(`User-Agent: ${USER_AGENT}\n`);

  const url = feedUrl("administrativ medarbejder");
  console.log(`Jobindex feed: ${url}`);
  const robots = await robotsAllows(url);
  console.log(`  robots.txt: ${robots.allowed ? "allows this request" : /unreachable|HTTP 5/.test(robots.reason ?? "") ? `could not be checked (${robots.reason}); Jobhunter will not search until it can` : `does NOT allow it (${robots.reason})`}`);
  if (robots.allowed) {
    try {
      const { text } = await politeFetch(url);
      const items = parseJobindexRss(text);
      console.log(`  feed: OK, ${items.length} listings parsed`);
      for (const i of items.slice(0, 3)) console.log(`   - ${i.title} | ${i.company || "?"} | ${i.location || "?"}`);
      if (items[0]) {
        const page = await robotsAllows(items[0].url);
        console.log(`  full ad pages: ${page.allowed ? "allowed by robots.txt" : `not allowed (${page.reason}); analysis will use feed text`}`);
      }
    } catch (e) {
      console.log(`  feed: FAILED (${(e as Error).message})`);
    }
  }

  console.log("\nIndeed: not contacted. Indeed's robots.txt disallows automated access to job pages and feeds, and it offers no public search API. Jobhunter uses browser links and manual import instead.");
}

main();
