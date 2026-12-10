"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { approveApplication, markApplied, restoreVersion, saveApplicationText } from "@/app/actions/applications";
import { Button, Input, Notice, btn } from "./ui";

const ACTIONS: [string, string][] = [
  ["regenerate_intro", "Regenerate introduction"],
  ["more_personal", "More personal"],
  ["more_confident", "More confident"],
  ["shorter", "Shorter"],
  ["more_creative", "More creative"],
  ["improve_danish", "Improve the Danish"],
];

type Version = { id: string; reason: string; createdAt: string };

export function ApplicationEditor(props: { id: string; initial: string; approved: boolean; jobStatus: string; versions: Version[] }) {
  const [text, setText] = useState(props.initial);
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [custom, setCustom] = useState("");
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  // Reset when the server sends a new version (after restore/approve).
  useEffect(() => {
    setText(props.initial);
    setSaved(true);
  }, [props.initial]);

  // Autosave edits after a short pause.
  useEffect(() => {
    if (saved) return;
    const t = setTimeout(async () => {
      await saveApplicationText(props.id, text);
      setSaved(true);
      router.refresh();
    }, 1200);
    return () => clearTimeout(t);
  }, [text, saved, props.id, router]);

  // Grow the textarea with its content.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 4}px`;
  }, [text]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  async function revise(instruction: string, extra?: { customInstruction?: string; selection?: { start: number; end: number } }) {
    setBusy(instruction);
    setError(null);
    try {
      if (!saved) {
        await saveApplicationText(props.id, text);
        setSaved(true);
      }
      const res = await fetch(`/api/applications/${props.id}/revise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction, currentText: text, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setText(data.text);
      setSaved(true);
      setSelection(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const trackSelection = () => {
    const el = ref.current;
    if (!el) return;
    setSelection(el.selectionEnd - el.selectionStart > 10 ? { start: el.selectionStart, end: el.selectionEnd } : null);
  };

  const locked = busy !== null;

  return (
    <div>
      <div className="sticky top-14 z-10 -mx-1 mb-4 flex flex-wrap items-center gap-1.5 border-b border-line bg-paper/95 px-1 py-3 backdrop-blur lg:top-0">
        {ACTIONS.map(([key, label]) => (
          <button key={key} className={btn("secondary", "sm")} disabled={locked} onClick={() => revise(key)}>
            {busy === key ? "Working…" : label}
          </button>
        ))}
        <button
          className={btn(selection ? "primary" : "secondary", "sm")}
          disabled={locked || !selection}
          title={selection ? "" : "Select a paragraph in the letter first"}
          onClick={() => selection && revise("rewrite_selection", { selection, customInstruction: custom || undefined })}
        >
          {busy === "rewrite_selection" ? "Rewriting…" : "Rewrite selection"}
        </button>
      </div>

      {error && <Notice tone="rust" className="mb-4">{error}</Notice>}

      <div className={`rounded-[var(--radius-md)] border bg-card transition-opacity ${locked ? "border-line opacity-60" : "border-line"}`}>
        <textarea
          ref={ref}
          value={text}
          readOnly={locked}
          onChange={(e) => {
            setText(e.target.value);
            setSaved(false);
          }}
          onSelect={trackSelection}
          onKeyUp={trackSelection}
          onMouseUp={trackSelection}
          spellCheck
          lang="da"
          aria-label="Application text"
          className="letter block min-h-[480px] w-full resize-none bg-transparent px-6 py-6 text-ink focus:outline-none sm:px-10 sm:py-9"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 text-[12.5px] text-ink-3">
          <span className="num">
            {words} words · {saved ? "Saved" : "Saving…"}
          </span>
          <span>{selection ? "Paragraph selected. Use “Rewrite selection”, optionally with an instruction below." : "Tip: select a paragraph to rewrite just that part."}</span>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Your own instruction, e.g. “mention that I'm available from February”" disabled={locked} />
        <Button disabled={locked || !custom.trim()} onClick={() => (selection ? revise("rewrite_selection", { selection, customInstruction: custom }) : revise("custom", { customInstruction: custom }))}>
          {busy === "custom" ? "Working…" : "Apply"}
        </Button>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-6">
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy text"}
        </Button>
        <a className={btn()} href={`/api/applications/${props.id}/export?format=pdf`}>
          Download PDF
        </a>
        <a className={btn()} href={`/api/applications/${props.id}/export?format=docx`}>
          Download Word
        </a>
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        {!props.approved ? (
          <Button variant="primary" disabled={pending || !saved || locked} onClick={() => start(() => approveApplication(props.id))}>
            Approve this version
          </Button>
        ) : props.jobStatus !== "APPLIED" && props.jobStatus !== "INTERVIEW" && props.jobStatus !== "OFFER" ? (
          <Button variant="primary" disabled={pending} onClick={() => start(() => markApplied(props.id))}>
            I've sent it: mark as applied
          </Button>
        ) : null}
        {props.approved && <span className="text-[13px] text-accent">Approved</span>}
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3">Jobhunter never sends anything on your behalf. Approve the text when you're happy with it, send it yourself through the employer's website, then mark it as applied.</p>

      {props.versions.length > 1 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-[13px] text-ink-2 hover:text-ink">Earlier versions ({props.versions.length})</summary>
          <ul className="mt-3 divide-y divide-line border-y border-line text-[13px]">
            {props.versions.map((v, i) => (
              <li key={v.id} className="flex items-center justify-between py-2">
                <span className="text-ink-2">
                  {new Date(v.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {v.reason.replace(/_/g, " ")}
                  {i === 0 && <span className="ml-2 text-ink-3">(current)</span>}
                </span>
                {i > 0 && (
                  <button className="link text-ink-2" disabled={locked || pending} onClick={() => start(() => restoreVersion(props.id, v.id))}>
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
