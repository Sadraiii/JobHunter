import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fmtDate, relTime } from "@/lib/labels";
import { loadFullProfile, profileCompleteness } from "@/lib/profile";
import { JobCard } from "@/components/JobCard";
import { ButtonLink, Empty, Notice, PageHeader, Section, Tag } from "@/components/ui";
import { markNotificationsRead } from "@/app/actions/settings";
import { completeReminder } from "@/app/actions/jobs";

export const metadata = { title: "Overview" };

const IN_PROGRESS = ["APPLICATION_GENERATED", "READY_TO_APPLY", "APPLIED", "FOLLOW_UP", "INTERVIEW"] as const;

export default async function OverviewPage() {
  const user = await requireUser();
  const uid = user.id;
  const base = { userId: uid };
  const [total, analysed, relevant, high, appsGenerated, inProgress, saved, lastSession, sources, notifications, reminders, top, searchProfiles, full] = await Promise.all([
    db.jobListing.count({ where: base }),
    db.jobListing.count({ where: { ...base, matchScore: { not: null } } }),
    db.jobListing.count({ where: { ...base, matchScore: { gte: env.relevantThreshold } } }),
    db.jobListing.count({ where: { ...base, matchScore: { gte: env.highMatchThreshold } } }),
    db.generatedApplication.count({ where: base }),
    db.jobListing.count({ where: { ...base, status: { in: [...IN_PROGRESS] } } }),
    db.jobListing.count({ where: { ...base, isSaved: true } }),
    db.searchSession.findFirst({ where: base, orderBy: { createdAt: "desc" }, include: { events: { where: { level: { in: ["warn", "error"] } }, orderBy: { createdAt: "desc" }, take: 3 } } }),
    db.jobSource.findMany({ where: { id: { in: ["jobindex", "indeed"] } } }),
    db.notification.findMany({ where: { ...base, readAt: null }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.reminder.findMany({ where: { ...base, doneAt: null, dueAt: { lte: new Date(Date.now() + 3 * 86400_000) } }, orderBy: { dueAt: "asc" }, take: 6, include: { job: { select: { title: true, company: true } } } }),
    db.jobListing.findMany({ where: { ...base, isDismissed: false, status: { in: ["NEW", "INTERESTED"] }, matchScore: { gte: env.relevantThreshold } }, orderBy: [{ matchScore: "desc" }, { firstSeenAt: "desc" }], take: 5 }),
    db.searchProfile.count({ where: base }),
    loadFullProfile(uid),
  ]);
  const completeness = profileCompleteness(full);
  const hasDemo = await db.jobListing.count({ where: { ...base, isDemo: true } });

  const stats: [string, number, string?][] = [
    ["Jobs discovered", total, "/opportunities?show=all"],
    ["Analysed", analysed],
    ["Relevant", relevant, `/opportunities?min=${env.relevantThreshold}`],
    ["High match", high, `/opportunities?min=${env.highMatchThreshold}`],
    ["Applications written", appsGenerated, "/applications"],
    ["In progress", inProgress, "/applications"],
    ["Saved", saved, "/opportunities?saved=1"],
  ];

  const setup: { done: boolean; label: string; href: string }[] = [
    { done: completeness.ready, label: "Add your CV or work experience", href: "/profile" },
    { done: searchProfiles > 0, label: "Create a search profile", href: "/search/profiles/new" },
    { done: env.aiConfigured, label: "Set up AI on the server: an Anthropic API key or Amazon Bedrock (for analysis and writing)", href: "/settings" },
  ];
  const needsSetup = setup.some((s) => !s.done);

  return (
    <>
      <PageHeader
        title={`Good to see you, ${user.name.split(" ")[0]}`}
        description={
          lastSession
            ? `Last search ${relTime(lastSession.createdAt)}: ${lastSession.newCount} new listing${lastSession.newCount === 1 ? "" : "s"}, ${lastSession.relevantCount} relevant.`
            : "No searches yet. Set up a search profile and Jobhunter will start collecting jobs for you."
        }
        actions={<ButtonLink href="/search" variant="primary">Find jobs</ButtonLink>}
      />

      {needsSetup && (
        <Section title="Getting started">
          <ol className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-card">
            {setup.map((s, i) => (
              <li key={s.label} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className={s.done ? "text-ink-3 line-through decoration-line-2" : "text-ink"}>
                  <span className="num mr-3 text-ink-3">{i + 1}</span>
                  {s.label}
                </span>
                {!s.done && (
                  <Link href={s.href} className="link shrink-0 text-[13px] text-accent">
                    Do this
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </Section>
      )}

      <section className="mb-12 grid grid-cols-2 border-y border-line sm:grid-cols-4 lg:grid-cols-7">
        {stats.map(([label, value, href]) => {
          const inner = (
            <>
              <span className="num block font-serif text-[30px] leading-none text-ink">{value}</span>
              <span className="mt-2 block text-[12.5px] text-ink-2">{label}</span>
            </>
          );
          return (
            <div key={label} className="border-line px-4 py-5 [&:not(:last-child)]:border-r max-sm:[&:nth-child(2n)]:border-r-0">
              {href ? (
                <Link href={href} className="block hover:opacity-80">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </div>
          );
        })}
      </section>

      <div className="grid gap-x-12 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <Section title="Best current opportunities" action={<Link href="/opportunities" className="link text-[13px] text-ink-2">All opportunities</Link>}>
            {top.length ? (
              <div>{top.map((j) => <JobCard key={j.id} job={j} compact />)}</div>
            ) : (
              <Empty title={total ? "No strong matches waiting" : "No jobs yet"} action={<ButtonLink href="/search" variant="secondary">Go to Find jobs</ButtonLink>}>
                {total
                  ? "Jobs that score as relevant and that you haven't acted on will show up here."
                  : "Run a search, or import a job you found yourself, and the best matches will appear here."}
              </Empty>
            )}
            {hasDemo > 0 && (
              <p className="mt-4 text-[12.5px] text-ink-3">
                Some listings are <Tag tone="amber">Demo data</Tag> for exploring the app. Remove them in <Link href="/settings" className="link">Settings</Link>.
              </p>
            )}
          </Section>
        </div>

        <aside className="min-w-0">
          <Section title="Search activity">
            {lastSession ? (
              <div className="space-y-3 text-[13.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-2">Status</span>
                  <SessionStatus status={lastSession.status} phase={lastSession.phase} />
                </div>
                <Row label="Last search" value={fmtDate(lastSession.createdAt, true)} />
                <Row label="Profile" value={lastSession.profileName} />
                <Row label="Listings found" value={lastSession.foundCount} />
                <Row label="New" value={lastSession.newCount} />
                <Row label="Analysed" value={lastSession.analysedCount} />
                <Row label="Sources searched" value={lastSession.sources.map((s) => (s === "jobindex" ? "Jobindex" : s === "indeed" ? "Indeed (assisted)" : s)).join(", ")} />
                {lastSession.events.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {lastSession.events.map((e) => (
                      <p key={e.id} className={e.level === "error" ? "text-rust" : "text-amber"}>
                        {e.message}
                      </p>
                    ))}
                  </div>
                )}
                <Link href={`/search/${lastSession.id}`} className="link inline-block pt-1 text-[13px] text-ink-2">
                  Search details
                </Link>
              </div>
            ) : (
              <p className="text-[13.5px] text-ink-2">Nothing has run yet.</p>
            )}
            {sources.some((s) => s.lastStatus && s.lastStatus !== "ok") && (
              <Notice tone="rust" className="mt-4">
                {sources
                  .filter((s) => s.lastStatus && s.lastStatus !== "ok")
                  .map((s) => (
                    <p key={s.id}>
                      <strong>{s.name}</strong> {s.lastStatus === "blocked" ? "is unavailable" : "had an error"}: {s.lastMessage}
                    </p>
                  ))}
              </Notice>
            )}
          </Section>

          {(reminders.length > 0 || notifications.length > 0) && (
            <Section
              title="Updates"
              action={
                notifications.length > 0 ? (
                  <form action={markNotificationsRead}>
                    <button className="text-[12.5px] text-ink-3 hover:text-ink">Mark read</button>
                  </form>
                ) : undefined
              }
            >
              <ul className="space-y-3 text-[13.5px]">
                {reminders.map((r) => (
                  <li key={r.id} className="flex gap-2.5">
                    <form action={completeReminder.bind(null, r.id, true)}>
                      <button className="mt-[3px] size-3.5 rounded-sm border border-line-2 hover:border-accent" aria-label="Mark reminder done" />
                    </form>
                    <div>
                      <p className={r.dueAt < new Date() ? "font-medium text-rust" : "text-ink"}>{r.title}</p>
                      <p className="text-[12.5px] text-ink-3">
                        {r.job ? (
                          <Link className="link" href={`/opportunities/${r.jobId}`}>
                            {r.job.title}
                          </Link>
                        ) : null}
                        {r.job ? " · " : ""}
                        due {relTime(r.dueAt)}
                      </p>
                    </div>
                  </li>
                ))}
                {notifications.map((n) => (
                  <li key={n.id}>
                    <Link href={n.href || "/"} className="block hover:opacity-80">
                      <p className="text-ink">{n.title}</p>
                      <p className="text-[12.5px] text-ink-3">
                        {n.body ? `${n.body} · ` : ""}
                        {relTime(n.createdAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </aside>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-ink-2">{label}</span>
      <span className="num truncate text-right text-ink">{value === "" || value == null ? "–" : value}</span>
    </div>
  );
}

function SessionStatus({ status, phase }: { status: string; phase: string }) {
  const map: Record<string, ["accent" | "amber" | "rust" | "neutral" | "slate", string]> = {
    QUEUED: ["neutral", "Queued"],
    RUNNING: ["slate", phase],
    COMPLETED: ["accent", "Finished"],
    CANCELLED: ["amber", "Stopped"],
    FAILED: ["rust", "Failed"],
  };
  const [tone, label] = map[status] ?? ["neutral", status];
  return <Tag tone={tone}>{label}</Tag>;
}
