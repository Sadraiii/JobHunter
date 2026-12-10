"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Field, Input, Notice } from "./ui";
import type { FormState } from "@/app/actions/auth";

export function AuthForm({ mode, action, allowSignup }: { mode: "login" | "signup"; action: (s: FormState, f: FormData) => Promise<FormState>; allowSignup: boolean }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <h1 className="h-page mb-6">{mode === "login" ? "Sign in" : "Create your account"}</h1>
      {mode === "signup" && (
        <Field label="Your name">
          <Input name="name" autoComplete="name" required />
        </Field>
      )}
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint={mode === "signup" ? "At least 10 characters." : undefined}>
        <Input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "signup" ? 10 : 1} />
      </Field>
      {state?.error && <Notice tone="rust">{state.error}</Notice>}
      <Button variant="primary" className="w-full" disabled={pending}>
        {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
      </Button>
      {allowSignup && (
        <p className="pt-2 text-center text-[13px] text-ink-2">
          {mode === "login" ? (
            <>
              No account yet? <Link className="link" href="/signup">Create one</Link>
            </>
          ) : (
            <>
              Already have an account? <Link className="link" href="/login">Sign in</Link>
            </>
          )}
        </p>
      )}
    </form>
  );
}
