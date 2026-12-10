import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fmtDate, relTime } from "@/lib/labels";
import { connectors } from "@/lib/sources/registry";
import { LiveSearch } from "@/components/LiveSearch";
import { StartSearchButton } from "@/components/StartSearchButton";
import { ImportJobForm } from "@/components/ImportJobForm";
import { ButtonLink, Empty, Notice, PageHeader, Section, Tag } from "@/components/ui";

export const metadata = { title: "Find jobs" };

const SCHEDULE: Record<string, string> = { OFF: "Manual only", DAILY: "Daily", TWICE_DAILY: "Twice a day", WEEKLY: "Weekly" };

export default async function SearchPage() {
  const user = await requireUser();
  const [profiles, active, history, sources] = await Promise.all([
    db.searchProfile.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    db.searchSession.findMany({ where: { userId: user.id, status: { in: ["QUEUED", "RUNNING"] } }, orderBy: { createdAt: "desc" } }),
    db.searchSession.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    db.jobSource.findMany(),
  ]);
  const sourceRow = (id: string) => sources.find((s) => s.id === id);
  const recentlyFinished = !active.length && history[0] && Date.now() - history[0].createdAt.getTime() < 30 * 60_000 ? history[0] : null;

  return (
    <>
      <PageHeader
        title="Find jobs"
        description="Search profiles describe what you're looking for. Run them now, or let them run on a schedule."
        actions={<ButtonLink href="/search/profiles/new" variant="primary">New search profile</ButtonLink>}
      />

      {!env.hasAnthropicKey && (
        <Notice className="mb-8">
          Searches will collect jobs, but they can't be analysed or scored until an Anthropic API key is added on the server. See <Link className="link" href="/settings">Settings</Link>.
        </Notice>
      )}

      {(active.length > 0 || recentlyFinished) && (
        <Section title={active.length ? "Running now" : "Latest search"}>
          <div className="space-y-4">
            {(active.length ? active : [recentlyFinished!]).map((s) => (
              <LiveSearch key={s.id} sessionId={s.id} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Search profiles">
        {profiles.length === 0 ? (
          <Empty title="No search profiles yet" action={<ButtonLink href="/search/profiles/new" variant="primary">Create a search profile</ButtonLink>}>
            For example “Administrative assistant in Copenhagen” or “Receptionist, part-time”. You can have as many as you like.
          </Empty>
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {profiles.map((p) => {
              const running = active.some((a) => a.searchProfileId === p.id);
              const indeedLinks = p.sources.includes("indeed") ? connectors.indeed.browserSearchLinks!(p) : [];
              return (
                <div key={p.id} className="py-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-[16px] font-semibold">{p.name}</h3>
                      <p className="mt-0.5 text-[13.5px] text-ink-2">
                        {[p.titles.join(", "), p.locations.join(", ") || p.homeLocation, p.maxCommuteKm ? `within ${p.maxCommuteKm} km` : null].filter(Boolean).join(" · ") || "No criteria yet"}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3">
                        {p.sources.map((s) => (
                          <Tag key={s}>{s === "indeed" ? "Indeed (assisted)" : connectors[s]?.name ?? s}</Tag>
                        ))}
                        <span className="ml-1">{SCHEDULE[p.schedule]}{p.schedule !== "OFF" && p.nextRunAt ? `, next ${relTime(p.nextRunAt)}` : ""}</span>
                        <span>· {p.lastRunAt ? `last run ${relTime(p.lastRunAt)}` : "never run"}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <ButtonLink href={`/search/profiles/${p.id}`} size="sm">
                        Edit
                      </ButtonLink>
                      <StartSearchButton profileId={p.id} disabled={running || !p.sources.includes("jobindex")} label={running ? "Running…" : "Start search"} />
                    </div>
                  </div>
                  {!p.sources.includes("jobindex") && p.sources.length > 0 && (
                    <p className="mt-2 text-[12.5px] text-ink-3">This profile only uses assisted sources, so there is nothing to search automatically. Use the links below.</p>
                  )}
                  {indeedLinks.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                      <span className="text-ink-3">Open on Indeed:</span>
                      {indeedLinks.map((l) => (
                        <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1 text-ink-2 hover:text-ink">
                          {l.label.replace(" on Indeed", "")} <ExternalLink size={11} strokeWidth={1.8} />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Add a job yourself">
        <p className="mb-4 max-w-2xl text-ink-2">
          Found something on Indeed, LinkedIn or a company website? Paste the link and the ad text, and it will be analysed and tracked like any other job.
        </p>
        <ImportJobForm />
      </Section>

      <Section title="Sources">
        <div className="grid gap-px overflow-hidden rounded-[var(--radius-md)] border border-line bg-line sm:grid-cols-2">
          {[connectors.jobindex, connectors.indeed].map((c) => {
            const row = sourceRow(c.id);
            return (
              <div key={c.id} className="bg-card p-5">
                <div className="mb-1 flex items-center justify-between">
                  <p className="font-medium">{c.name}</p>
                  {row?.lastStatus === "ok" && <Tag tone="accent">Working</Tag>}
                  {row?.lastStatus === "blocked" && <Tag tone="rust">Unavailable</Tag>}
                  {row?.lastStatus === "error" && <Tag tone="amber">Error</Tag>}
                  {!row?.lastStatus && <Tag>{c.automated ? "Not used yet" : "Assisted"}</Tag>}
                </div>
                <p className="text-[12.5px] text-ink-3">{c.accessMethod}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{c.policyNote}</p>
                {row?.lastCheckedAt && (
                  <p className="mt-2 text-[12.5px] text-ink-3">
                    Last checked {relTime(row.lastCheckedAt)}
                    {row.lastMessage ? `: ${row.lastMessage}` : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Previous searches">
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[13.5px]">
              <thead className="text-[12px] text-ink-3">
                <tr className="border-b border-line">
                  <th className="py-2 pr-4 font-medium">When</th>
                  <th className="py-2 pr-4 font-medium">Profile</th>
                  <th className="py-2 pr-4 font-medium">How</th>
                  <th className="py-2 pr-4 text-right font-medium">Found</th>
                  <th className="py-2 pr-4 text-right font-medium">New</th>
                  <th className="py-2 pr-4 text-right font-medium">Relevant</th>
                  <th className="py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-line last:border-0">
                    <td className="py-2.5 pr-4">
                      <Link className="link" href={`/search/${h.id}`}>
                        {fmtDate(h.createdAt, true)}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4 text-ink-2">{h.profileName}</td>
                    <td className="py-2.5 pr-4 text-ink-3">{h.trigger === "SCHEDULED" ? "Scheduled" : "Manual"}</td>
                    <td className="num py-2.5 pr-4 text-right">{h.foundCount}</td>
                    <td className="num py-2.5 pr-4 text-right">{h.newCount}</td>
                    <td className="num py-2.5 pr-4 text-right">{h.relevantCount}</td>
                    <td className="py-2.5">
                      <Tag tone={h.status === "COMPLETED" ? "accent" : h.status === "FAILED" ? "rust" : h.status === "CANCELLED" ? "amber" : "slate"}>
                        {{ QUEUED: "Queued", RUNNING: "Running", COMPLETED: "Finished", CANCELLED: "Stopped", FAILED: "Failed" }[h.status]}
                      </Tag>
                      {h.errorCount > 0 && <span className="ml-2 text-[12px] text-rust">{h.errorCount} source error{h.errorCount > 1 ? "s" : ""}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-2">No searches yet.</p>
        )}
      </Section>
    </>
  );
}
