import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/labels";
import { LiveSearch } from "@/components/LiveSearch";
import { PageHeader, Section } from "@/components/ui";
import { JobCard } from "@/components/JobCard";

export const metadata = { title: "Search" };

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const user = await requireUser();
  const { sessionId } = await params;
  const s = await db.searchSession.findFirst({ where: { id: sessionId, userId: user.id } });
  if (!s) notFound();
  const jobs = await db.jobListing.findMany({
    where: { userId: user.id, sessions: { some: { sessionId, isNew: true } } },
    orderBy: [{ matchScore: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }],
    take: 100,
  });
  return (
    <>
      <PageHeader title={`Search: ${s.profileName}`} description={`${s.trigger === "SCHEDULED" ? "Scheduled" : "Started"} ${fmtDate(s.createdAt, true)}`} actions={<Link href="/search" className="link text-ink-2">Back to Find jobs</Link>} />
      <Section title="Progress">
        <LiveSearch sessionId={s.id} showLink={false} />
      </Section>
      <Section title={`New listings from this search (${jobs.length})`}>
        {jobs.length ? jobs.map((j) => <JobCard key={j.id} job={j} />) : <p className="text-ink-2">No new listings from this search.</p>}
      </Section>
    </>
  );
}
