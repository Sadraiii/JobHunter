"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { stopSearch } from "@/app/actions/search";
import { Button, Tag } from "./ui";

type Event = { id: string; level: string; message: string; createdAt: string };
type Session = {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "CANCELLED" | "FAILED";
  phase: string;
  profileName: string;
  foundCount: number;
  newCount: number;
  duplicateCount: number;
  filteredCount: number;
  analysedCount: number;
  relevantCount: number;
  errorCount: number;
  events: Event[];
};

const ACTIVE = new Set(["QUEUED", "RUNNING"]);

export function LiveSearch({ sessionId, initial, showLink = true }: { sessionId: string; initial?: Session; showLink?: boolean }) {
  const [s, setS] = useState<Session | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const wasActive = useRef(initial ? ACTIVE.has(initial.status) : true);
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/search/${sessionId}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: Session = await res.json();
        if (stop) return;
        setS(data);
        setError(null);
        if (ACTIVE.has(data.status)) timer = setTimeout(poll, 1500);
        else if (wasActive.current) {
          wasActive.current = false;
          router.refresh(); // pull in the new jobs and counters
        }
      } catch (e) {
        if (!stop) {
          setError("Lost contact with the server. Retrying…");
          timer = setTimeout(poll, 4000);
        }
      }
    };
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [sessionId, router]);

  useEffect(() => {
    logRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [s?.events.length]);

  if (!s) return <p className="text-ink-3">Loading…</p>;
  const active = ACTIVE.has(s.status);
  const counters: [string, number][] = [
    ["Found", s.foundCount],
    ["New", s.newCount],
    ["Already known", s.duplicateCount],
    ["Filtered out", s.filteredCount],
    ["Analysed", s.analysedCount],
    ["Relevant", s.relevantCount],
  ];

  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {active && <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-50" /><span className="relative inline-flex size-2 rounded-full bg-accent" /></span>}
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{active ? s.phase : s.status === "COMPLETED" ? "Search finished" : s.status === "CANCELLED" ? "Search stopped" : "Search failed"}</p>
            <p className="text-[12.5px] text-ink-3">“{s.profileName}”</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!active && <Tag tone={s.status === "COMPLETED" ? "accent" : s.status === "FAILED" ? "rust" : "amber"}>{s.status === "COMPLETED" ? "Finished" : s.status === "FAILED" ? "Failed" : "Stopped"}</Tag>}
          {active && (
            <Button size="sm" variant="secondary" disabled={pending || s.phase === "Stopping…"} onClick={() => start(() => stopSearch(sessionId))}>
              {s.phase === "Stopping…" ? "Stopping…" : "Stop search"}
            </Button>
          )}
          {!active && showLink && (
            <Link className="link text-[13px] text-ink-2" href={`/opportunities?session=${s.id}`}>
              View results
            </Link>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-3 border-b border-line sm:grid-cols-6">
        {counters.map(([label, n]) => (
          <div key={label} className="border-line px-5 py-3 [&:not(:last-child)]:border-r max-sm:[&:nth-child(3)]:border-r-0 max-sm:[&:nth-child(-n+3)]:border-b">
            <dd className="num text-[20px] leading-tight text-ink">{n}</dd>
            <dt className="text-[12px] text-ink-3">{label}</dt>
          </div>
        ))}
      </dl>
      <ol ref={logRef} className="max-h-60 space-y-1 overflow-y-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed" aria-live="polite">
        {s.events.map((e) => (
          <li key={e.id} className={e.level === "error" ? "text-rust" : e.level === "warn" ? "text-amber" : "text-ink-2"}>
            <span className="mr-3 text-ink-3">{new Date(e.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
            {e.message}
          </li>
        ))}
        {!s.events.length && <li className="text-ink-3">Waiting for the worker to pick up the search…</li>}
      </ol>
      {error && <p className="border-t border-line px-5 py-2 text-[12.5px] text-amber">{error}</p>}
    </div>
  );
}
