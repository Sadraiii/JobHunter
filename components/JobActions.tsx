"use client";

import { useTransition, useState } from "react";
import { requestAnalysis, setDismissed, toggleSaved } from "@/app/actions/jobs";
import { btn } from "./ui";
import Link from "next/link";

export function JobActions({ jobId, isSaved, isDismissed, analysisState, hasScore, compact }: { jobId: string; isSaved: boolean; isDismissed: boolean; analysisState: string; hasScore: boolean; compact?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = analysisState === "queued" || analysisState === "running";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Link href={`/opportunities/${jobId}`} className={btn("secondary", "sm")}>
        View job
      </Link>
      {!hasScore && (
        <button
          className={btn("ghost", "sm")}
          disabled={pending || busy}
          onClick={() =>
            start(async () => {
              const r = await requestAnalysis(jobId);
              if (r?.error) setError(r.error);
            })
          }
        >
          {busy ? "Analysing…" : "Analyse"}
        </button>
      )}
      <Link href={`/opportunities/${jobId}#write`} className={btn("ghost", "sm")}>
        Write application
      </Link>
      {!compact && (
        <>
          <button className={btn("ghost", "sm")} disabled={pending} onClick={() => start(() => toggleSaved(jobId))} aria-pressed={isSaved}>
            {isSaved ? "Saved ✓" : "Save"}
          </button>
          <button className={btn("ghost", "sm", "text-ink-3")} disabled={pending} onClick={() => start(() => setDismissed(jobId, !isDismissed))}>
            {isDismissed ? "Restore" : "Dismiss"}
          </button>
        </>
      )}
      {error && <p className="basis-full text-[12.5px] text-rust">{error}</p>}
    </div>
  );
}
