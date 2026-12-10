import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SOURCE_LABELS, STATUS_LABELS, STATUS_TONE, fmtDate, relTime } from "@/lib/labels";
import { loadFullProfile, profileCompleteness } from "@/lib/profile";
import { STYLES } from "@/lib/ai/writingRules";
import { addNote, addReminder, completeReminder, deleteNote, deleteReminder, setDismissed, toggleSaved, updateJobText } from "@/app/actions/jobs";
import { AnalyseButton, StatusSelect } from "@/components/JobControls";
import { GenerateForm } from "@/components/GenerateForm";
import { Button, Field, Input, Notice, Score, Section, Tag, Textarea, btn } from "@/components/ui";

type Qual = { requirement: string; met: "yes" | "partly" | "no" | "unknown"; evidence: string };
const MET: Record<Qual["met"], [string, string]> = {
  yes: ["Met", "text-accent"],
  partly: ["Partly", "text-slate"],
  no: ["Not met", "text-rust"],
  unknown: ["Unknown", "text-ink-3"],
};
const BREAKDOWN_LABELS: Record<string, string> = { skills: "Skills", experience: "Experience", education: "Education", language: "Language", location: "Location", employment: "Employment terms", overall: "Overall suitability" };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await db.jobListing.findFirst({ where: { id, userId: user.id }, select: { title: true } });
  return { title: job?.title ?? "Job" };
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await db.jobListing.findFirst({
    where: { id, userId: user.id },
    include: {
      description: true,
      analyses: { orderBy: { createdAt: "desc" }, take: 1 },
      applications: { orderBy: { createdAt: "desc" }, select: { id: true, style: true, createdAt: true, approvedAt: true } },
      notes: { orderBy: { createdAt: "desc" } },
      reminders: { orderBy: { dueAt: "asc" } },
      events: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!job) notFound();
  const a = job.analyses[0];
  const completeness = profileCompleteness(await loadFullProfile(user.id));
  const breakdown = (a?.breakdown ?? {}) as Record<string, number>;
  const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  const quals = (v: unknown) => (Array.isArray(v) ? (v as Qual[]) : []);

  return (
    <>
      <div className="mb-6 text-[13px]">
        <Link href="/opportunities" className="text-ink-3 hover:text-ink">
          ← Opportunities
        </Link>
      </div>
      <header className="mb-10 border-b border-line pb-8">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <Tag>{SOURCE_LABELS[job.sourceId] ?? job.sourceId}</Tag>
          {job.isDemo && <Tag tone="amber">Demo data</Tag>}
          <Tag tone={STATUS_TONE[job.status]}>{STATUS_LABELS[job.status]}</Tag>
          {job.isDismissed && <Tag tone="rust">Dismissed</Tag>}
          {job.timesSeen > 1 && <span className="text-[12.5px] text-ink-3">Seen in {job.timesSeen} searches</span>}
        </div>
        <h1 className="h-page max-w-3xl">{job.title}</h1>
        <p className="mt-2 text-[15px] text-ink-2">
          {[job.company, job.location, job.distanceKm != null ? `about ${job.distanceKm} km from home` : null].filter(Boolean).join(" · ")}
        </p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-ink-2">
          {job.postedAt && <div><dt className="inline text-ink-3">Posted </dt><dd className="inline">{fmtDate(job.postedAt)}</dd></div>}
          <div><dt className="inline text-ink-3">Found </dt><dd className="inline">{fmtDate(job.firstSeenAt)}</dd></div>
          {job.deadline && <div><dt className="inline text-ink-3">Deadline </dt><dd className="inline">{job.deadline}</dd></div>}
          {job.employmentType && <div><dt className="inline text-ink-3">Type </dt><dd className="inline">{job.employmentType}</dd></div>}
          {job.workMode && <div><dt className="inline text-ink-3">Work mode </dt><dd className="inline">{job.workMode}</dd></div>}
          {job.salaryText && <div><dt className="inline text-ink-3">Salary </dt><dd className="inline">{job.salaryText}</dd></div>}
        </dl>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <a href={job.url} target="_blank" rel="noopener noreferrer nofollow" className={btn("primary")}>
            Open the original ad <ExternalLink size={14} strokeWidth={1.8} />
          </a>
          <form action={toggleSaved.bind(null, job.id)}>
            <Button>{job.isSaved ? "Saved ✓" : "Save job"}</Button>
          </form>
          <form action={setDismissed.bind(null, job.id, !job.isDismissed)}>
            <Button variant="ghost">{job.isDismissed ? "Restore" : "Dismiss"}</Button>
          </form>
        </div>
      </header>

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <Section title="Match analysis">
            {a ? (
              <div className="space-y-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-8">
                  <Score value={a.score} size="lg" />
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{a.headline}</p>
                    <p className="mt-2 leading-relaxed text-ink-2">{a.explanation}</p>
                    {!a.basedOnFullText && <p className="mt-2 text-[13px] text-amber">Based on a short teaser of the ad. Paste the full text below for a more reliable analysis.</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
                  {Object.entries(BREAKDOWN_LABELS).map(([k, label]) =>
                    breakdown[k] != null ? (
                      <div key={k} className="flex items-center justify-between gap-4 border-b border-line py-1.5 text-[13.5px]">
                        <span className="text-ink-2">{label}</span>
                        <Score value={breakdown[k]} />
                      </div>
                    ) : null,
                  )}
                </div>

                <div>
                  <h3 className="mb-2 font-medium">What they're looking for</h3>
                  <p className="leading-relaxed text-ink-2">{a.employerNeeds}</p>
                </div>

                {list(a.responsibilities).length > 0 && (
                  <div>
                    <h3 className="mb-2 font-medium">The actual work</h3>
                    <ul className="list-disc space-y-1 pl-5 text-ink-2 marker:text-ink-3">{list(a.responsibilities).map((r) => <li key={r}>{r}</li>)}</ul>
                  </div>
                )}

                {[["Required", a.requiredQualifications], ["Nice to have", a.preferredQualifications]].map(([label, v]) =>
                  quals(v).length ? (
                    <div key={label as string}>
                      <h3 className="mb-2 font-medium">{label as string}</h3>
                      <ul className="divide-y divide-line border-y border-line">
                        {quals(v).map((q, i) => (
                          <li key={i} className="grid gap-1 py-2.5 sm:grid-cols-[1fr_88px] sm:gap-4">
                            <div>
                              <p className="text-ink">{q.requirement}</p>
                              {q.evidence && <p className="text-[13px] text-ink-3">{q.evidence}</p>}
                            </div>
                            <span className={`text-[13px] font-medium sm:text-right ${MET[q.met][1]}`}>{MET[q.met][0]}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null,
                )}

                <div className="grid gap-6 sm:grid-cols-2">
                  {a.experienceRequirements && (
                    <div>
                      <h3 className="mb-1 font-medium">Experience</h3>
                      <p className="text-ink-2">{a.experienceRequirements}</p>
                    </div>
                  )}
                  {a.languageRequirements && (
                    <div>
                      <h3 className="mb-1 font-medium">Language</h3>
                      <p className="text-ink-2">{a.languageRequirements}</p>
                    </div>
                  )}
                  {list(a.personalCharacteristics).length > 0 && (
                    <div>
                      <h3 className="mb-1 font-medium">Personal qualities they mention</h3>
                      <p className="text-ink-2">{list(a.personalCharacteristics).join(", ")}</p>
                    </div>
                  )}
                  <div>
                    <h3 className="mb-1 font-medium">Is it realistic?</h3>
                    <p className="text-ink-2">
                      <span className={a.realistic ? "text-accent" : "text-amber"}>{a.realistic ? "Yes. " : "It's a stretch. "}</span>
                      {a.realisticReason}
                    </p>
                  </div>
                </div>

                <div className="grid gap-6 sm:grid-cols-2">
                  {list(a.attractions).length > 0 && (
                    <div>
                      <h3 className="mb-2 font-medium">What makes it attractive</h3>
                      <ul className="list-disc space-y-1 pl-5 text-ink-2 marker:text-accent">{list(a.attractions).map((r) => <li key={r}>{r}</li>)}</ul>
                    </div>
                  )}
                  {list(a.challenges).length > 0 && (
                    <div>
                      <h3 className="mb-2 font-medium">Possible challenges</h3>
                      <ul className="list-disc space-y-1 pl-5 text-ink-2 marker:text-amber">{list(a.challenges).map((r) => <li key={r}>{r}</li>)}</ul>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-ink-3">
                  <span>Analysed {relTime(a.createdAt)}</span>
                  <AnalyseButton jobId={job.id} state={job.analysisState} label="Analyse again" variant="secondary" />
                </div>
              </div>
            ) : (
              <div className="rounded-[var(--radius-md)] border border-dashed border-line-2 p-6">
                <p className="mb-4 max-w-prose text-ink-2">
                  Not analysed yet. The analysis reads the whole ad, compares it with your profile, separates requirements from wishes, and explains the score in plain language.
                </p>
                <AnalyseButton jobId={job.id} state={job.analysisState} />
              </div>
            )}
          </Section>

          <Section title="Write an application">
            <div id="write" className="scroll-mt-8">
              {job.applications.length > 0 && (
                <ul className="mb-6 divide-y divide-line border-y border-line">
                  {job.applications.map((app) => (
                    <li key={app.id} className="flex items-center justify-between py-2.5 text-[13.5px]">
                      <Link href={`/applications/${app.id}`} className="link">
                        {STYLES[app.style as keyof typeof STYLES]?.label ?? app.style}, {fmtDate(app.createdAt, true)}
                      </Link>
                      {app.approvedAt ? <Tag tone="accent">Approved</Tag> : <Tag>Draft</Tag>}
                    </li>
                  ))}
                </ul>
              )}
              <GenerateForm jobId={job.id} profileReady={completeness.ready} missing={completeness.missing} />
            </div>
          </Section>

          <Section title="The job ad">
            {!job.description?.isComplete && (
              <Notice className="mb-4">
                Only a short teaser of this ad is stored{job.sourceId === "indeed" ? "" : " (the full page couldn't be read automatically)"}. Open the original ad, copy the text, and paste it here for a better analysis and application.
              </Notice>
            )}
            {job.description?.text ? <div className="prose-ad">{job.description.text}</div> : <p className="text-ink-3">No text stored.</p>}
            {job.description?.fetchedFrom && job.description.fetchedFrom !== "pasted" && (
              <p className="mt-3 text-[12.5px] text-ink-3">Text from {job.description.fetchedFrom.replace(/^https?:\/\//, "").slice(0, 80)}</p>
            )}
            <details className="mt-5">
              <summary className="cursor-pointer text-[13px] text-ink-2 hover:text-ink">{job.description?.isComplete ? "Replace the ad text" : "Paste the full ad text"}</summary>
              <form action={updateJobText.bind(null, job.id)} className="mt-3 space-y-3">
                <Textarea name="text" rows={10} required minLength={50} defaultValue={job.description?.isComplete ? job.description.text : ""} />
                <Button>Save text</Button>
              </form>
            </details>
          </Section>
        </div>

        <aside className="min-w-0">
          <Section title="Status">
            <StatusSelect jobId={job.id} status={job.status} />
            <p className="mt-2 text-[12.5px] text-ink-3">Jobhunter never sends applications. You apply yourself and update the status here.</p>
          </Section>

          <Section title="Reminders">
            {job.reminders.length > 0 && (
              <ul className="mb-3 space-y-2 text-[13.5px]">
                {job.reminders.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2">
                    <form action={completeReminder.bind(null, r.id, !r.doneAt)} className="flex gap-2">
                      <button className={`mt-[3px] size-3.5 shrink-0 rounded-sm border ${r.doneAt ? "border-accent bg-accent" : "border-line-2"}`} aria-label={r.doneAt ? "Mark not done" : "Mark done"} />
                      <span className={r.doneAt ? "text-ink-3 line-through" : r.dueAt < new Date() ? "text-rust" : ""}>
                        {r.title}
                        <span className="block text-[12px] text-ink-3">{fmtDate(r.dueAt, true)}</span>
                      </span>
                    </form>
                    <form action={deleteReminder.bind(null, r.id)}>
                      <button className="text-[12px] text-ink-3 hover:text-rust" aria-label="Delete reminder">×</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={addReminder} className="space-y-2">
              <input type="hidden" name="jobId" value={job.id} />
              <Input name="title" placeholder="Follow up on application" required />
              <div className="flex gap-2">
                <Input name="dueAt" type="datetime-local" required className="min-w-0" />
                <Button>Add</Button>
              </div>
            </form>
          </Section>

          <Section title="Notes">
            <form action={addNote.bind(null, job.id)} className="mb-3 space-y-2">
              <Textarea name="body" rows={2} placeholder="Spoke to Mette from HR, interview likely next week…" required />
              <Button size="sm">Add note</Button>
            </form>
            <ul className="space-y-3">
              {job.notes.map((n) => (
                <li key={n.id} className="text-[13.5px]">
                  <p className="whitespace-pre-wrap text-ink">{n.body}</p>
                  <p className="mt-0.5 text-[12px] text-ink-3">
                    {fmtDate(n.createdAt, true)} ·{" "}
                    <form action={deleteNote.bind(null, n.id)} className="inline">
                      <button className="hover:text-rust">Delete</button>
                    </form>
                  </p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Timeline">
            <ol className="relative space-y-3 border-l border-line pl-4 text-[13px]">
              {job.events.map((e) => (
                <li key={e.id}>
                  <span className="absolute -left-[3px] mt-[7px] size-[5px] rounded-full bg-line-2" />
                  <p className="text-ink">{e.message}</p>
                  <p className="text-[12px] text-ink-3">{fmtDate(e.createdAt, true)}</p>
                </li>
              ))}
            </ol>
          </Section>
        </aside>
      </div>
    </>
  );
}
