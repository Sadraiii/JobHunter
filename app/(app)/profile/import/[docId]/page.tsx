import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ExtractedProfile } from "@/lib/ai/extractProfile";
import { applyExtraction } from "@/app/actions/profile";
import { Button, Checkbox, Notice, PageHeader, Section } from "@/components/ui";

export const metadata = { title: "Review CV import" };

export default async function ImportReview({ params }: { params: Promise<{ docId: string }> }) {
  const user = await requireUser();
  const { docId } = await params;
  const doc = await db.document.findFirst({ where: { id: docId, userId: user.id } });
  if (!doc?.extractedProfile) notFound();
  const x = doc.extractedProfile as unknown as ExtractedProfile;
  const existingExp = await db.workExperience.findMany({ where: { userId: user.id }, select: { title: true, employer: true } });
  const known = new Set(existingExp.map((e) => `${e.title}|${e.employer}`.toLowerCase()));

  const basics = (["fullName", "headline", "email", "phone", "city", "summary"] as const).filter((k) => x[k]);
  const LABEL = { fullName: "Name", headline: "Headline", email: "Email", phone: "Phone", city: "City", summary: "Summary" };

  return (
    <>
      <PageHeader
        title="Review what was found"
        description={`From ${doc.filename}. Untick anything that's wrong or that you don't want in your profile. You can edit everything afterwards.`}
        actions={<Link href="/profile" className="link text-ink-2">Cancel</Link>}
      />
      {x.unclear.length > 0 && (
        <Notice className="mb-8">
          <p className="mb-1 font-medium">Please double-check:</p>
          <ul className="list-disc pl-5">{x.unclear.map((u) => <li key={u}>{u}</li>)}</ul>
        </Notice>
      )}
      <form action={applyExtraction.bind(null, doc.id)} className="max-w-3xl">
        {basics.length > 0 && (
          <Section title="About you">
            <div className="space-y-2">
              {basics.map((k) => (
                <Checkbox key={k} name="basic" value={k} defaultChecked label={<span><span className="text-ink-3">{LABEL[k]}:</span> {x[k].length > 160 ? x[k].slice(0, 160) + "…" : x[k]}</span>} />
              ))}
            </div>
          </Section>
        )}
        {x.experiences.length > 0 && (
          <Section title="Work experience">
            <div className="space-y-3">
              {x.experiences.map((e, i) => {
                const dup = known.has(`${e.title}|${e.employer}`.toLowerCase());
                return (
                  <Checkbox
                    key={i}
                    name="experience"
                    value={i}
                    defaultChecked={!dup}
                    className="items-start"
                    label={
                      <span>
                        <span className="font-medium">{e.title}, {e.employer}</span>
                        <span className="text-ink-3"> · {e.startDate || "?"} – {e.endDate || "now"}{dup ? " · already in your profile" : ""}</span>
                        {e.description && <span className="block text-[13px] text-ink-2">{e.description.slice(0, 220)}{e.description.length > 220 ? "…" : ""}</span>}
                      </span>
                    }
                  />
                );
              })}
            </div>
          </Section>
        )}
        {x.educations.length > 0 && (
          <Section title="Education">
            <div className="space-y-2">
              {x.educations.map((e, i) => (
                <Checkbox key={i} name="education" value={i} defaultChecked label={`${e.degree}${e.field ? `, ${e.field}` : ""} · ${e.institution} (${e.startDate || "?"} – ${e.endDate || "?"})`} />
              ))}
            </div>
          </Section>
        )}
        {x.courses.length > 0 && (
          <Section title="Courses and certificates">
            <div className="space-y-2">
              {x.courses.map((c, i) => (
                <Checkbox key={i} name="course" value={i} defaultChecked label={[c.name, c.provider, c.year].filter(Boolean).join(" · ")} />
              ))}
            </div>
          </Section>
        )}
        {x.skills.length > 0 && (
          <Section title="Skills">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {x.skills.map((s, i) => (
                <Checkbox key={i} name="skill" value={i} defaultChecked label={s.name} />
              ))}
            </div>
          </Section>
        )}
        {x.languages.length > 0 && (
          <Section title="Languages">
            <div className="space-y-2">
              {x.languages.map((l, i) => (
                <Checkbox key={i} name="language" value={i} defaultChecked label={`${l.language}${l.level !== "UNKNOWN" ? ` (${l.level.toLowerCase()})` : " (level not stated, set it afterwards)"}`} />
              ))}
            </div>
          </Section>
        )}
        {(x.strengths.length > 0 || x.achievements.length > 0) && (
          <Section title="Strengths and achievements">
            <div className="space-y-2">
              {x.strengths.map((s, i) => (
                <Checkbox key={`s${i}`} name="strength" value={i} defaultChecked label={<span><span className="text-ink-3">Strength:</span> {s}</span>} />
              ))}
              {x.achievements.map((s, i) => (
                <Checkbox key={`a${i}`} name="achievement" value={i} defaultChecked label={<span><span className="text-ink-3">Achievement:</span> {s}</span>} />
              ))}
            </div>
          </Section>
        )}
        <div className="border-t border-line pt-6">
          <Button variant="primary">Add selected to my profile</Button>
        </div>
      </form>
    </>
  );
}
