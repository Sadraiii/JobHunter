"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { generateApplication } from "@/app/actions/jobs";
import { Button, Field, Notice, Textarea } from "./ui";
import clsx from "clsx";

const STYLE_OPTIONS: [string, string, string][] = [
  ["WARM", "Warm and personal", "Her voice and motivation come through."],
  ["PROFESSIONAL", "Professional and confident", "Calm, clear and competent."],
  ["CREATIVE", "Creative and distinctive", "A memorable angle, still credible."],
  ["SHORT", "Short and direct", "About 180 words."],
  ["TRADITIONAL", "Traditional Danish", "The classic structure."],
  ["CUSTOM", "Custom style", "Describe it yourself."],
];

const STEPS = ["Reading the ad and your profile", "Planning the angle", "Writing in Danish", "Editing for clichés and facts"];

export function GenerateForm({ jobId, profileReady, missing }: { jobId: string; profileReady: boolean; missing: string[] }) {
  const [style, setStyle] = useState("WARM");
  const [taskId, setTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [pending, start] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (!taskId) return;
    let stop = false;
    const began = Date.now();
    const clock = setInterval(() => setElapsed(Math.round((Date.now() - began) / 1000)), 1000);
    const poll = async () => {
      if (stop) return;
      const r = await fetch(`/api/tasks/${taskId}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (r?.status === "DONE" && r.result?.applicationId) {
        router.push(`/applications/${r.result.applicationId}`);
        return;
      }
      if (r?.status === "FAILED") {
        setError(r.lastError ?? "Writing failed.");
        setTaskId(null);
        return;
      }
      setTimeout(poll, 3000);
    };
    poll();
    return () => {
      stop = true;
      clearInterval(clock);
    };
  }, [taskId, router]);

  if (taskId) {
    // Progress is time-based only as a hint; the real state comes from the task status.
    return (
      <div className="rounded-[var(--radius-md)] border border-line bg-card p-5">
        <p className="font-medium">Writing your application…</p>
        <p className="mt-1 text-[13px] text-ink-3">This usually takes one to three minutes. You can leave this page; the application will appear under Applications when it's ready.</p>
        <ul className="mt-4 space-y-1.5 text-[13.5px] text-ink-2">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <p className="num mt-4 text-[12.5px] text-ink-3">{elapsed}s</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setError(null);
          const r = await generateApplication(jobId, fd);
          if ("error" in r && r.error) setError(r.error);
          else if ("taskId" in r && r.taskId) setTaskId(r.taskId);
        });
      }}
      className="space-y-5"
    >
      {!profileReady && (
        <Notice>
          Your profile has no work experience or CV yet, so there is very little true material to write from. <a href="/profile" className="link">Add it first</a> for a much better application.
        </Notice>
      )}
      {profileReady && missing.length > 0 && <p className="text-[13px] text-ink-3">Tip: your profile is missing {missing.join(", ")}. Adding it gives the writer more to work with.</p>}
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Writing style</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {STYLE_OPTIONS.map(([value, label, hint]) => (
            <label key={value} className={clsx("cursor-pointer rounded-[var(--radius-md)] border px-3 py-2.5 transition-colors", style === value ? "border-accent bg-accent-soft/50" : "border-line-2 bg-card hover:border-ink-3")}>
              <input type="radio" name="style" value={value} checked={style === value} onChange={() => setStyle(value)} className="sr-only" />
              <span className="block text-[13.5px] font-medium">{label}</span>
              <span className="block text-[12.5px] text-ink-3">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {style === "CUSTOM" && (
        <Field label="Describe the style">
          <Textarea name="customStyle" rows={2} placeholder="E.g. calm and understated, a little humour, no long sentences" />
        </Field>
      )}
      <Field label="Anything the writer should know for this job?" hint="Optional. Why this job appeals to you, someone you spoke to, things to emphasise or leave out. Only what you write here is added; nothing is invented.">
        <Textarea name="extraNotes" rows={3} />
      </Field>
      {error && <Notice tone="rust">{error}</Notice>}
      <Button variant="primary" disabled={pending}>
        {pending ? "Starting…" : "Write application"}
      </Button>
    </form>
  );
}
