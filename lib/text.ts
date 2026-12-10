import { createHash } from "node:crypto";

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø", aring: "å", Aring: "Å",
  eacute: "é", Eacute: "É", ouml: "ö", Ouml: "Ö", auml: "ä", Auml: "Ä", uuml: "ü", Uuml: "Ü",
  ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•",
};

export function decodeEntities(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code] ?? m;
  });
}

/** Converts untrusted HTML into plain text. Never renders or executes anything. */
export function htmlToText(html: string, maxLen = 30_000) {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template|head|nav|footer|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s.length > maxLen ? s.slice(0, maxLen) + "…" : s;
}

/** Cleans untrusted plain text (e.g. pasted job ads, extracted documents). */
export function cleanText(s: string, maxLen = 40_000) {
  const t = s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
  return t.length > maxLen ? t.slice(0, maxLen) + "…" : t;
}

export function normalise(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(a\/s|aps|as|i\/s|p\/s|k\/s|ivs|ab|ltd|gmbh|inc)\b/g, "")
    .replace(/[^a-z0-9æøå]+/g, " ")
    .trim();
}

export function fingerprint(title: string, company: string, location: string) {
  const city = normalise(location.replace(/\d+/g, " ")).split(" ")[0] ?? "";
  return createHash("sha256").update(`${normalise(title)}|${normalise(company)}|${city}`).digest("hex").slice(0, 32);
}

const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|source$|from$|tk$|ttk$|spa$|sid$)/i;

export function canonicalUrl(raw: string) {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^m\./, "www.");
    for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    let s = u.toString();
    if (s.endsWith("/")) s = s.slice(0, -1);
    return s;
  } catch {
    return raw.trim();
  }
}

export function splitList(s: string | null | undefined) {
  return (s ?? "")
    .split(/[,\n;]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 50);
}
