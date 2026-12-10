import Link from "next/link";
import type { JobStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATUS_LABELS, fmtDate, relTime } from "@/lib/labels";
import { addReminder, completeReminder, deleteReminder } from "@/app/actions/jobs";
import { StatusSelect } from "@/components/JobControls";
import { Button, ButtonLink, Empty, Input, PageHeader, Score, Section } from "@/components/ui";

export const metadata = { title: "Applications" };

const PIPELINE: JobStatus[] = ["INTERESTED", "APPLICATION_GENERATED", "READY_TO_APPLY", "APPLIED", "FOLLOW_UP", "INTERVIEW", "OFFER", "REJECTED"];

export default async function ApplicationsPage() {
  const user = await requireUser();
  const [jobs, reminders] = await Promise.all([
    db.jobListing.findMany({
      where: { userId: user.id, status: { in: PIPELINE } },
      orderBy: { updatedAt: "desc" },
      include: {
        applications: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, approvedAt: true } },
        reminders: { where: { doneAt: null }, orderBy: { dueAt: "asc" }, take: 1 },
        events: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    db.reminder.findMany({ where: { userId: user.id, doneAt: null }, orderBy: { dueAt: "asc" }, include: { job: { select: { title: true, company: true } } } }),
  ]);
  const counts = Object.fromEntries(PIPELINE.map((s) => [s, jobs.filter((j) => j.status === s).length]));

  return (
    <>
      <PageHeader title="Applications" description="Where you stand with every employer." />

      <section className="mb-12 grid grid-cols-2 border-y border-line sm:grid-cols-4 lg:grid-cols-8">
        {PIPELINE.map((s) => (
          <a key={s} href={`#${s}`} className="border-line px-3 py-4 hover:bg-paper-2/60 [&:not(:last-child)]:border-r">
            <span className="num block font-serif text-[26px] leading-none">{counts[s]}</span>
            <span className="mt-1.5 block text-[12px] leading-tight text-ink-2">{STATUS_LABELS[s]}</span>
          </a>
        ))}
      </section>

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {jobs.length === 0 ? (
            <Empty title="Nothing in progress yet" action={<ButtonLink href="/opportunities" variant="primary">Browse opportunities</ButtonLink>}>
              When you mark a job as interesting, write an application, or apply, it appears here.
            </Empty>
          ) : (
            PIPELINE.filter((s) => counts[s] > 0).map((s) => (
              <Section key={s} title={`${STATUS_LABELS[s]} (${counts[s]})`}>
                <div id={s} className="scroll-mt-20 divide-y divide-line border-y border-line">
                  {jobs
                    .filter((j) => j.status === s)
                    .map((j) => (
                      <div key={j.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-center">
                        <div className="min-w-0">
                          <Link href={`/opportunities/${j.id}`} className="font-medium hover:underline hover:decoration-line-2 hover:underline-offset-4">
                            {j.title}
                          </Link>
                          <p className="text-[13px] text-ink-2">{[j.company, j.location].filter(Boolean).join(" · ")}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-3">
                            <Score value={j.matchScore} />
                            {j.applications[0] && (
                              <Link className="link" href={`/applications/${j.applications[0].id}`}>
                                {j.applications[0].approvedAt ? "Approved application" : "Draft application"}
                              </Link>
                            )}
                            {j.reminders[0] && <span className={j.reminders[0].dueAt < new Date() ? "text-rust" : ""}>Reminder {relTime(j.reminders[0].dueAt)}</span>}
                            {j.events[0] && <span>{j.events[0].message.replace(/^Status: /, "")} {relTime(j.events[0].createdAt)}</span>}
                            {j.deadline && <span>Deadline {j.deadline}</span>}
                          </div>
                        </div>
                        <StatusSelect jobId={j.id} status={j.status} />
                      </div>
                    ))}
                </div>
              </Section>
            ))
          )}
        </div>

        <aside className="min-w-0">
          <Section title="Reminders">
            {reminders.length ? (
              <ul className="mb-5 space-y-3 text-[13.5px]">
                {reminders.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2">
                    <div className="flex gap-2">
                      <form action={completeReminder.bind(null, r.id, true)}>
                        <button className="mt-[3px] size-3.5 rounded-sm border border-line-2 hover:border-accent" aria-label="Mark done" />
                      </form>
                      <div>
                        <p className={r.dueAt < new Date() ? "text-rust" : "text-ink"}>{r.title}</p>
                        <p className="text-[12px] text-ink-3">
                          {fmtDate(r.dueAt, true)}
                          {r.job && (
                            <>
                              {" · "}
                              <Link className="link" href={`/opportunities/${r.jobId}`}>
                                {r.job.company || r.job.title}
                              </Link>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <form action={deleteReminder.bind(null, r.id)}>
                      <button className="text-[12px] text-ink-3 hover:text-rust" aria-label="Delete">×</button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-5 text-[13.5px] text-ink-2">No open reminders.</p>
            )}
            <form action={addReminder} className="space-y-2">
              <Input name="title" placeholder="New reminder" required />
              <div className="flex gap-2">
                <Input name="dueAt" type="datetime-local" required className="min-w-0" />
                <Button>Add</Button>
              </div>
            </form>
            <p className="mt-2 text-[12px] text-ink-3">Due reminders appear on the Overview page.</p>
          </Section>
        </aside>
      </div>
    </>
  );
}
