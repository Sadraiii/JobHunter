import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { JobListing } from "@prisma/client";
import { SOURCE_LABELS, STATUS_LABELS, STATUS_TONE, fmtDate } from "@/lib/labels";
import { JobActions } from "./JobActions";
import { Score, Tag } from "./ui";

export function JobCard({ job, compact }: { job: JobListing; compact?: boolean }) {
  const meta = [job.company, job.location, job.distanceKm != null ? `~${job.distanceKm} km` : null, job.employmentType].filter(Boolean);
  return (
    <article className="group border-b border-line py-5 first:pt-0 last:border-b-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            {job.isDemo ? <Tag tone="amber">Demo data</Tag> : <Tag>{SOURCE_LABELS[job.sourceId] ?? job.sourceId}</Tag>}
            {job.status !== "NEW" && <Tag tone={STATUS_TONE[job.status]}>{STATUS_LABELS[job.status]}</Tag>}
            {job.isSaved && <Tag tone="slate">Saved</Tag>}
            {job.postedAt && <span className="text-[12.5px] text-ink-3">Posted {fmtDate(job.postedAt)}</span>}
            {!job.postedAt && <span className="text-[12.5px] text-ink-3">Found {fmtDate(job.firstSeenAt)}</span>}
          </div>
          <h3 className="text-[16px] leading-snug font-semibold text-ink">
            <Link href={`/opportunities/${job.id}`} className="hover:underline hover:decoration-line-2 hover:underline-offset-4">
              {job.title}
            </Link>
          </h3>
          {meta.length > 0 && <p className="mt-0.5 text-[13.5px] text-ink-2">{meta.join(" · ")}</p>}
          {job.matchSummary && <p className="mt-2 max-w-[68ch] text-[13.5px] leading-relaxed text-ink-2">{job.matchSummary}</p>}
          {!job.matchSummary && job.analysisState === "failed" && <p className="mt-2 text-[13px] text-rust">Analysis failed. You can try again.</p>}
        </div>
        <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
          <Score value={job.matchScore} />
          <a href={job.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-[12.5px] text-ink-2 hover:text-ink">
            Original ad <ExternalLink size={12} strokeWidth={1.8} />
          </a>
        </div>
      </div>
      <div className="mt-3">
        <JobActions jobId={job.id} isSaved={job.isSaved} isDismissed={job.isDismissed} analysisState={job.analysisState} hasScore={job.matchScore != null} compact={compact} />
      </div>
    </article>
  );
}
