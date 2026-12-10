"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod/v4";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { clearLoginAttempts, createSession, destroySession, hashPassword, loginRateLimited, verifyPassword } from "@/lib/auth";

export type FormState = { error?: string } | undefined;

const LoginSchema = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse({ email: String(form.get("email") ?? "").trim().toLowerCase(), password: form.get("password") });
  if (!parsed.success) return { error: "Enter your email and password." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}:${parsed.data.email}`;
  if (loginRateLimited(key)) return { error: "Too many attempts. Please wait 15 minutes and try again." };
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) return { error: "That email and password don't match." };
  clearLoginAttempts(key);
  await createSession(user.id);
  redirect("/");
}

const SignupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(200),
  password: z.string().min(10, "Use at least 10 characters.").max(200),
});

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  if (!env.allowSignup) return { error: "Sign-up is turned off on this server." };
  const parsed = SignupSchema.safeParse({ name: form.get("name"), email: String(form.get("email") ?? "").trim().toLowerCase(), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (await db.user.findUnique({ where: { email: parsed.data.email } })) return { error: "An account with that email already exists." };
  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      profile: { create: { fullName: parsed.data.name, email: parsed.data.email } },
    },
  });
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
