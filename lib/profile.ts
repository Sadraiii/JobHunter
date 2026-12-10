import { db } from "./db";

const LANG_DA: Record<string, string> = { BASIC: "basic", CONVERSATIONAL: "conversational", FLUENT: "fluent", NATIVE: "native" };

export async function loadFullProfile(userId: string) {
  const [profile, experiences, educations, courses, skills, languages, documents] = await Promise.all([
    db.userProfile.findUnique({ where: { userId } }),
    db.workExperience.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
    db.education.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
    db.course.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    db.skill.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    db.languageSkill.findMany({ where: { userId }, orderBy: { language: "asc" } }),
    db.document.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true, kind: true, filename: true, extractedText: true, createdAt: true } }),
  ]);
  return { profile, experiences, educations, courses, skills, languages, documents };
}

export type FullProfile = Awaited<ReturnType<typeof loadFullProfile>>;

export function profileCompleteness(p: FullProfile) {
  const missing: string[] = [];
  if (!p.profile?.fullName) missing.push("your name");
  if (!p.experiences.length) missing.push("work experience");
  if (!p.educations.length) missing.push("education");
  if (!p.skills.length) missing.push("skills");
  if (!p.languages.length) missing.push("languages");
  if (!p.profile?.strengths.length) missing.push("personal strengths");
  return { missing, ready: p.experiences.length > 0 || p.documents.some((d) => d.kind === "CV" && d.extractedText) };
}

/**
 * The factual foundation given to the AI. Everything here was entered or
 * approved by the user. The AI is told it may not claim anything beyond it.
 */
export function profileAsText(p: FullProfile, opts: { includeCvText?: boolean; includeContact?: boolean } = {}) {
  const lines: string[] = [];
  const pr = p.profile;
  if (pr) {
    if (pr.fullName) lines.push(`Name: ${pr.fullName}`);
    if (pr.headline) lines.push(`Headline: ${pr.headline}`);
    if (pr.city) lines.push(`Lives in: ${pr.city}`);
    if (opts.includeContact) {
      if (pr.email) lines.push(`Email: ${pr.email}`);
      if (pr.phone) lines.push(`Phone: ${pr.phone}`);
    }
    if (pr.summary) lines.push(`\nAbout her (own words):\n${pr.summary}`);
  }
  if (p.experiences.length) {
    lines.push("\nWORK EXPERIENCE");
    for (const e of p.experiences) {
      lines.push(`- ${e.title}, ${e.employer}${e.location ? ` (${e.location})` : ""}, ${e.startDate || "?"} – ${e.endDate || "present"}`);
      if (e.description) lines.push(`  ${e.description.replace(/\n/g, "\n  ")}`);
      for (const h of e.highlights) lines.push(`  • ${h}`);
    }
  }
  if (p.educations.length) {
    lines.push("\nEDUCATION");
    for (const e of p.educations) lines.push(`- ${e.degree}${e.field ? ` in ${e.field}` : ""}, ${e.institution}, ${e.startDate || "?"} – ${e.endDate || "?"}${e.description ? `. ${e.description}` : ""}`);
  }
  if (p.courses.length) {
    lines.push("\nCOURSES & CERTIFICATES");
    for (const c of p.courses) lines.push(`- ${c.name}${c.provider ? `, ${c.provider}` : ""}${c.year ? ` (${c.year})` : ""}${c.isCertificate ? " [certificate]" : ""}`);
  }
  if (p.skills.length) {
    lines.push("\nSKILLS");
    for (const s of p.skills) lines.push(`- ${s.name}${s.category ? ` [${s.category}]` : ""}: ${s.level.toLowerCase()}`);
  }
  if (p.languages.length) {
    lines.push("\nLANGUAGES");
    for (const l of p.languages) lines.push(`- ${l.language}: spoken ${LANG_DA[l.spoken]}, written ${LANG_DA[l.written]}`);
  }
  if (pr?.strengths.length) lines.push(`\nPERSONAL STRENGTHS (her own assessment)\n${pr.strengths.map((s) => `- ${s}`).join("\n")}`);
  if (pr?.achievements.length) lines.push(`\nACHIEVEMENTS\n${pr.achievements.map((s) => `- ${s}`).join("\n")}`);
  if (pr?.careerPreferences) lines.push(`\nCAREER PREFERENCES\n${pr.careerPreferences}`);
  if (pr?.personalNotes) lines.push(`\nPERSONAL INFORMATION SHE IS HAPPY TO MENTION\n${pr.personalNotes}`);
  if (pr?.thingsToAvoid) lines.push(`\nNEVER MENTION\n${pr.thingsToAvoid}`);
  if (opts.includeCvText) {
    const cv = p.documents.find((d) => d.kind === "CV" && d.extractedText);
    if (cv?.extractedText) lines.push(`\nTEXT OF HER CURRENT CV (${cv.filename})\n${cv.extractedText.slice(0, 15000)}`);
  }
  return lines.join("\n").trim() || "(The profile is empty.)";
}

export function previousApplicationSamples(p: FullProfile, max = 2) {
  return p.documents
    .filter((d) => d.kind === "PREVIOUS_APPLICATION" && d.extractedText)
    .slice(0, max)
    .map((d) => ({ filename: d.filename, text: d.extractedText!.slice(0, 6000) }));
}
