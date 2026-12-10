"use client";

import { useActionState } from "react";
import { changePassword, type PwState } from "@/app/actions/settings";
import { Button, Field, Input, Notice } from "./ui";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePassword, undefined);
  return (
    <form action={action} className="grid max-w-xl gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="Current password">
        <Input name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="New password">
        <Input name="next" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Button disabled={pending}>Change</Button>
      {state?.error && <Notice tone="rust" className="sm:col-span-3">{state.error}</Notice>}
      {state?.ok && <Notice tone="accent" className="sm:col-span-3">Password changed.</Notice>}
    </form>
  );
}
