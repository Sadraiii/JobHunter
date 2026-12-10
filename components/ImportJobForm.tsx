"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { importJob, type ImportState } from "@/app/actions/search";
import { Button, Field, Input, Notice, Textarea } from "./ui";

export function ImportJobForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importJob, undefined);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button onClick={() => setOpen(true)} variant="secondary">
        Import a job from a link
      </Button>
    );
  return (
    <form
      // Submit manually so React doesn't clear the fields when there is an error.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="space-y-4 rounded-[var(--radius-md)] border border-line bg-card p-5">
      <Field label="Link to the job ad" hint="From Indeed, Jobindex, a company website, anywhere.">
        <Input name="url" type="url" required placeholder="https://" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Job title" hint="Optional">
          <Input name="title" />
        </Field>
        <Field label="Company" hint="Optional">
          <Input name="company" />
        </Field>
        <Field label="Location" hint="Optional">
          <Input name="location" />
        </Field>
      </div>
      <Field
        label="Job ad text"
        hint="Paste the full description. Required for Indeed links. For other sites, leave it empty and Jobhunter will try to read the page, if the site allows it."
      >
        <Textarea name="text" rows={7} />
      </Field>
      {state?.error && (
        <Notice tone="rust">
          {state.error}{" "}
          {state.jobId && (
            <Link className="link" href={`/opportunities/${state.jobId}`}>
              Open it
            </Link>
          )}
        </Notice>
      )}
      {state?.jobId && !state.error && (
        <Notice tone="accent">
          Added.{" "}
          <Link className="link font-medium" href={`/opportunities/${state.jobId}`}>
            Open the job
          </Link>
        </Notice>
      )}
      <div className="flex gap-2">
        <Button variant="primary" disabled={pending}>
          {pending ? "Adding…" : "Add job"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
    </form>
  );
}
