"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { uploadDocument, type UploadState } from "@/app/actions/profile";
import { Button, Notice, Select } from "./ui";

export function UploadForm() {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadDocument, undefined);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select name="kind" defaultValue="CV" className="sm:w-56">
          <option value="CV">CV</option>
          <option value="PREVIOUS_APPLICATION">Previous application</option>
          <option value="CERTIFICATE">Certificate / diploma</option>
          <option value="OTHER">Other</option>
        </Select>
        <input
          name="file"
          type="file"
          required
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="block w-full text-[13.5px] text-ink-2 file:mr-3 file:h-9 file:rounded-[var(--radius-md)] file:border file:border-line-2 file:bg-card file:px-3 file:text-[13.5px] file:font-medium file:text-ink hover:file:bg-paper-2"
        />
        <Button variant="primary" disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </Button>
      </div>
      <p className="text-[12.5px] text-ink-3">PDF or Word (.docx), up to 10 MB. Files are stored privately on the server and are only used to build your profile.</p>
      {state?.error && <Notice tone="rust">{state.error}</Notice>}
      {state?.ok && (
        <Notice tone="accent">
          {state.ok}{" "}
          <button type="button" className="link" onClick={() => router.refresh()}>
            Refresh
          </button>
        </Notice>
      )}
    </form>
  );
}
