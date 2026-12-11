"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, useTransition } from "react";
import { sendAssistantMessage } from "@/app/actions/assistant";
import { Button, Notice, Textarea } from "./ui";

type Turn = { role: "user" | "assistant"; text: string };

const SUGGESTIONS = [
  "Which of my new jobs fit me best, and why?",
  "Do I have any deadlines or follow-ups coming up?",
  "What should I improve in my profile to score better?",
  "Summarise the applications I've written so far.",
];

export function AssistantChat({ enabled }: { enabled: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, pending]);

  function send(text: string) {
    const msg = text.trim();
    if (!msg || pending) return;
    // A failed reply leaves the user's message last; replace it rather than stacking two.
    const base = turns.length && turns[turns.length - 1].role === "user" ? turns.slice(0, -1) : turns;
    const next: Turn[] = [...base, { role: "user", text: msg }];
    setTurns(next);
    setDraft("");
    setError(null);
    start(async () => {
      const r = await sendAssistantMessage(next);
      if (r.reply) setTurns([...next, { role: "assistant", text: r.reply }]);
      else setError(r.error ?? "Something went wrong.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {turns.length === 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!enabled || pending}
              onClick={() => send(s)}
              className="rounded-[var(--radius-md)] border border-line px-3 py-2.5 text-left text-[13.5px] text-ink-2 transition-colors hover:bg-paper-2/60 hover:text-ink disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3" aria-live="polite">
        {turns.map((t, i) => (
          <div
            key={i}
            className={clsx(
              "max-w-[46rem] whitespace-pre-wrap rounded-[var(--radius-md)] px-3.5 py-2.5 text-[14px] leading-relaxed",
              t.role === "user" ? "self-end bg-paper-2 text-ink" : "self-start border border-line text-ink",
            )}
          >
            {t.text}
          </div>
        ))}
        {pending && <p className="text-[13px] text-ink-3">Looking through your jobs and profile…</p>}
        <div ref={end} />
      </div>

      {error && <Notice tone="rust">{error}</Notice>}

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
          rows={3}
          maxLength={8000}
          disabled={!enabled}
          placeholder={enabled ? "Ask about your jobs, applications or profile…" : "The assistant is off until AI is set up on the server."}
          aria-label="Message to the assistant"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12.5px] text-ink-3">The assistant can read your data in JobHunter but can't change anything.</p>
          <div className="flex gap-2">
            {turns.length > 0 && (
              <Button type="button" size="sm" disabled={pending} onClick={() => { setTurns([]); setError(null); }}>
                New conversation
              </Button>
            )}
            <Button type="submit" variant="primary" size="sm" disabled={!enabled || pending || !draft.trim()}>
              Send
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
