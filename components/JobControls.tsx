"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { requestAnalysis, setJobStatus } from "@/app/actions/jobs";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/labels";
import { Button, Select } from "./ui";

export function StatusSelect({ jobId, status }: { jobId: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <Select
      aria-label="Application status"
      defaultValue={status}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        start(() => setJobStatus(jobId, v));
      }}
    >
      {STATUS_ORDER.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABELS[s]}
        </option>
      ))}
    </Select>
  );
}

/** Starts an analysis and polls until it's done, then refreshes the page. */
export function AnalyseButton({ jobId, state, label = "Analyse this job", variant = "primary" }: { jobId: string; state: string; label?: string; variant?: "primary" | "secondary" }) {
  const [busy, setBusy] = useState(state === "queued" || state === "running");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (!busy) return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      const r = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (r && (r.analysisState === "done" || r.analysisState === "failed")) {
        setBusy(false);
        if (r.analysisState === "failed") setError("The analysis failed. Check the server log or try again.");
        router.refresh();
        return;
      }
      setTimeout(tick, 2500);
    };
    const t = setTimeout(tick, 2500);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [busy, jobId, router]);

  return (
    <div>
      <Button
        variant={variant}
        disabled={busy || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await requestAnalysis(jobId);
            if (r?.error) setError(r.error);
            else setBusy(true);
          })
        }
      >
        {busy ? "Reading the ad and comparing it with your profile…" : label}
      </Button>
      {error && <p className="mt-2 text-[13px] text-rust">{error}</p>}
    </div>
  );
}
