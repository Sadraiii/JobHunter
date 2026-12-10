import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/labels";
import { loadFullProfile, profileCompleteness } from "@/lib/profile";
import {
  deleteDocument,
  deleteProfileItem,
  retryExtraction,
  saveBasics,
  saveCourse,
  saveEducation,
  saveExperience,
  saveLanguage,
  saveSkills,
} from "@/app/actions/profile";
import { UploadForm } from "@/components/UploadForm";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Button, Checkbox, Field, Input, Notice, PageHeader, Section, Select, Tag, Textarea } from "@/components/ui";

export const metadata = { title: "My profile" };

const KIND: Record<string, string> = { CV: "CV", PREVIOUS_APPLICATION: "Previous application", CERTIFICATE: "Certificate", OTHER: "Other" };
const LEVEL: Record<string, string> = { BASIC: "Basic", GOOD: "Good", STRONG: "Strong", EXPERT: "Expert", CONVERSATIONAL: "Conversational", FLUENT: "Fluent", NATIVE: "Native" };

function Remove({ kind, id }: { kind: Parameters<typeof deleteProfileItem>[0]; id: string }) {
  return (
    <form action={deleteProfileItem.bind(null, kind, id)}>
      <button className="text-[12.5px] text-ink-3 hover:text-rust">Remove</button>
    </form>
  );
}

export default async function ProfilePage() {
  const user = await requireUser();
  const full = await loadFullProfile(user.id);
  const p = full.profile;
  const { missing } = profileCompleteness(full);
  const processing = full.documents.some((d) => d.kind === "CV" && !d.extractedText);
  const docs = await import("@/lib/db").then(({ db }) =>
    db.document.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, kind: true, filename: true, createdAt: true, extractionStatus: true, extractionError: true, sizeBytes: true } }),
  );
  const pendingDocs = docs.some((d) => d.extractionStatus === "PENDING");

  return (
    <>
      <AutoRefresh active={pendingDocs || processing} />
      <PageHeader
        title="My profile"
        description="This is the only source of facts the AI uses about you. It never adds experience, qualifications or achievements that aren't written here."
      />
      {missing.length > 0 && <Notice className="mb-10">Still missing: {missing.join(", ")}. Upload your CV to fill most of it in automatically, then review the result.</Notice>}

      <Section title="Documents">
        <UploadForm />
        {docs.length > 0 && (
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <a href={`/api/documents/${d.id}`} className="link truncate font-medium">
                    {d.filename}
                  </a>
                  <p className="text-[12.5px] text-ink-3">
                    {KIND[d.kind]} · {(d.sizeBytes / 1024).toFixed(0)} KB · {fmtDate(d.createdAt)}
                  </p>
                  {d.extractionStatus === "FAILED" && <p className="text-[12.5px] text-rust">{d.extractionError}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {d.extractionStatus === "PENDING" && <Tag tone="slate">Reading…</Tag>}
                  {d.extractionStatus === "EXTRACTED" && (
                    <Link href={`/profile/import/${d.id}`} className="text-[13px] font-medium text-accent hover:underline">
                      Review what was found
                    </Link>
                  )}
                  {d.extractionStatus === "REVIEWED" && <Tag tone="accent">{d.kind === "CV" ? "Reviewed" : "Ready"}</Tag>}
                  {d.extractionStatus === "FAILED" && (
                    <form action={retryExtraction.bind(null, d.id)}>
                      <button className="text-[13px] text-ink-2 hover:text-ink">Try again</button>
                    </form>
                  )}
                  <form action={deleteDocument.bind(null, d.id)}>
                    <button className="text-[12.5px] text-ink-3 hover:text-rust">Delete</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[12.5px] text-ink-3">Previous applications are used only to learn how you write, never as a source of facts.</p>
      </Section>

      <Section title="About you">
        <form action={saveBasics} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name">
              <Input name="fullName" defaultValue={p?.fullName ?? ""} />
            </Field>
            <Field label="Headline" hint="E.g. Administrative coordinator with 6 years in healthcare">
              <Input name="headline" defaultValue={p?.headline ?? ""} />
            </Field>
            <Field label="Email (for the letter header)">
              <Input name="email" type="email" defaultValue={p?.email ?? ""} />
            </Field>
            <Field label="Phone (for the letter header)">
              <Input name="phone" defaultValue={p?.phone ?? ""} />
            </Field>
            <Field label="Where you live">
              <Input name="city" defaultValue={p?.city ?? ""} />
            </Field>
          </div>
          <Field label="About you, in your own words" hint="A few sentences about who you are professionally. The writer uses your wording as a guide to your voice.">
            <Textarea name="summary" rows={4} defaultValue={p?.summary ?? ""} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Personal strengths" hint="One per line. Ideally with a short example.">
              <Textarea name="strengths" rows={5} defaultValue={p?.strengths.join("\n") ?? ""} />
            </Field>
            <Field label="Achievements" hint="One per line. Concrete things you did or improved.">
              <Textarea name="achievements" rows={5} defaultValue={p?.achievements.join("\n") ?? ""} />
            </Field>
          </div>
          <Field label="Career preferences" hint="What kind of workplace and work you want, and why.">
            <Textarea name="careerPreferences" rows={3} defaultValue={p?.careerPreferences ?? ""} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Personal details you're happy to mention" hint="E.g. family, hobbies, volunteering, why you moved to Denmark.">
              <Textarea name="personalNotes" rows={3} defaultValue={p?.personalNotes ?? ""} />
            </Field>
            <Field label="Never mention" hint="Topics applications must avoid.">
              <Textarea name="thingsToAvoid" rows={3} defaultValue={p?.thingsToAvoid ?? ""} />
            </Field>
          </div>
          <Button variant="primary">Save</Button>
        </form>
      </Section>

      <Section title="Work experience">
        <ul className="mb-4 divide-y divide-line border-y border-line">
          {full.experiences.map((e) => (
            <li key={e.id} className="py-4">
              <details>
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">
                      {e.title}, {e.employer}
                    </p>
                    <p className="text-[13px] text-ink-3">
                      {e.startDate || "?"} – {e.endDate || "now"}
                      {e.location ? ` · ${e.location}` : ""}
                    </p>
                    {e.description && <p className="mt-1 line-clamp-2 max-w-prose text-[13.5px] text-ink-2">{e.description}</p>}
                  </div>
                  <span className="shrink-0 text-[12.5px] text-ink-3">Edit</span>
                </summary>
                <ExperienceForm e={e} />
                <div className="mt-2">
                  <Remove kind="workExperience" id={e.id} />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details>
          <summary className="cursor-pointer text-[13.5px] font-medium text-accent">Add work experience</summary>
          <ExperienceForm />
        </details>
      </Section>

      <Section title="Education">
        <ul className="mb-4 divide-y divide-line border-y border-line">
          {full.educations.map((e) => (
            <li key={e.id} className="py-4">
              <details>
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">
                      {e.degree}
                      {e.field ? `, ${e.field}` : ""}
                    </p>
                    <p className="text-[13px] text-ink-3">
                      {e.institution} · {e.startDate || "?"} – {e.endDate || "?"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[12.5px] text-ink-3">Edit</span>
                </summary>
                <EducationForm e={e} />
                <div className="mt-2">
                  <Remove kind="education" id={e.id} />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details>
          <summary className="cursor-pointer text-[13.5px] font-medium text-accent">Add education</summary>
          <EducationForm />
        </details>
      </Section>

      <Section title="Courses and certificates">
        <ul className="mb-4 divide-y divide-line border-y border-line">
          {full.courses.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-3">
              <div>
                <p>
                  {c.name} {c.isCertificate && <Tag tone="slate">Certificate</Tag>}
                </p>
                <p className="text-[13px] text-ink-3">{[c.provider, c.year].filter(Boolean).join(" · ")}</p>
              </div>
              <Remove kind="course" id={c.id} />
            </li>
          ))}
        </ul>
        <form action={saveCourse} className="grid gap-3 sm:grid-cols-[2fr_1.5fr_80px_auto_auto] sm:items-end">
          <Field label="Course or certificate">
            <Input name="name" required />
          </Field>
          <Field label="Provider">
            <Input name="provider" />
          </Field>
          <Field label="Year">
            <Input name="year" />
          </Field>
          <Checkbox name="isCertificate" label="Certificate" className="h-9" />
          <Button>Add</Button>
        </form>
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Skills">
          <div className="mb-4 flex flex-wrap gap-1.5">
            {full.skills.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5 rounded-[3px] border border-line bg-card py-0.5 pr-1 pl-2 text-[13px]">
                {s.name}
                <span className="text-ink-3">{LEVEL[s.level]}</span>
                <form action={deleteProfileItem.bind(null, "skill", s.id)} className="inline">
                  <button className="px-1 text-ink-3 hover:text-rust" aria-label={`Remove ${s.name}`}>
                    ×
                  </button>
                </form>
              </span>
            ))}
            {!full.skills.length && <p className="text-[13.5px] text-ink-3">No skills yet.</p>}
          </div>
          <form action={saveSkills} className="space-y-3">
            <Field label="Skills" hint="Comma-separated, e.g. Outlook, Excel, Navision, booking systems">
              <Input name="names" required />
            </Field>
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <Field label="Category">
                <Input name="category" placeholder="IT systems" />
              </Field>
              <Field label="Level">
                <Select name="level" defaultValue="GOOD">
                  {["BASIC", "GOOD", "STRONG", "EXPERT"].map((l) => (
                    <option key={l} value={l}>{LEVEL[l]}</option>
                  ))}
                </Select>
              </Field>
              <Button>Add</Button>
            </div>
          </form>
        </Section>

        <Section title="Languages">
          <ul className="mb-4 divide-y divide-line border-y border-line">
            {full.languages.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2.5 text-[13.5px]">
                <span>
                  <span className="font-medium">{l.language}</span>
                  <span className="text-ink-3">
                    {" "}
                    · spoken {LEVEL[l.spoken].toLowerCase()}, written {LEVEL[l.written].toLowerCase()}
                  </span>
                </span>
                <Remove kind="languageSkill" id={l.id} />
              </li>
            ))}
            {!full.languages.length && <li className="py-2.5 text-[13.5px] text-ink-3">No languages yet.</li>}
          </ul>
          <form action={saveLanguage} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
            <Field label="Language" className="col-span-2 sm:col-span-1">
              <Input name="language" required placeholder="Danish" />
            </Field>
            {(["spoken", "written"] as const).map((k) => (
              <Field key={k} label={k === "spoken" ? "Spoken" : "Written"}>
                <Select name={k} defaultValue="FLUENT">
                  {["BASIC", "CONVERSATIONAL", "FLUENT", "NATIVE"].map((l) => (
                    <option key={l} value={l}>{LEVEL[l]}</option>
                  ))}
                </Select>
              </Field>
            ))}
            <Button>Add</Button>
          </form>
        </Section>
      </div>
    </>
  );
}

function ExperienceForm({ e }: { e?: { id: string; title: string; employer: string; location: string; startDate: string; endDate: string; description: string; highlights: string[] } }) {
  return (
    <form action={saveExperience} className="mt-4 space-y-4 rounded-[var(--radius-md)] border border-line bg-card p-5">
      <input type="hidden" name="id" value={e?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title">
          <Input name="title" required defaultValue={e?.title} />
        </Field>
        <Field label="Employer">
          <Input name="employer" required defaultValue={e?.employer} />
        </Field>
        <Field label="Location">
          <Input name="location" defaultValue={e?.location} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" hint="YYYY-MM">
            <Input name="startDate" defaultValue={e?.startDate} />
          </Field>
          <Field label="To" hint="Empty if current">
            <Input name="endDate" defaultValue={e?.endDate} />
          </Field>
        </div>
      </div>
      <Field label="What you did">
        <Textarea name="description" rows={3} defaultValue={e?.description} />
      </Field>
      <Field label="Highlights" hint="One per line: results, responsibilities, systems you used.">
        <Textarea name="highlights" rows={3} defaultValue={e?.highlights.join("\n")} />
      </Field>
      <Button variant="primary">{e ? "Save" : "Add"}</Button>
    </form>
  );
}

function EducationForm({ e }: { e?: { id: string; degree: string; institution: string; field: string; startDate: string; endDate: string; description: string } }) {
  return (
    <form action={saveEducation} className="mt-4 space-y-4 rounded-[var(--radius-md)] border border-line bg-card p-5">
      <input type="hidden" name="id" value={e?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Degree / programme">
          <Input name="degree" required defaultValue={e?.degree} />
        </Field>
        <Field label="Institution">
          <Input name="institution" required defaultValue={e?.institution} />
        </Field>
        <Field label="Field">
          <Input name="field" defaultValue={e?.field} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input name="startDate" defaultValue={e?.startDate} />
          </Field>
          <Field label="To">
            <Input name="endDate" defaultValue={e?.endDate} />
          </Field>
        </div>
      </div>
      <Field label="Notes">
        <Textarea name="description" rows={2} defaultValue={e?.description} />
      </Field>
      <Button variant="primary">{e ? "Save" : "Add"}</Button>
    </form>
  );
}
