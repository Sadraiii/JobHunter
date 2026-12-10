import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { signup } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { Notice } from "@/components/ui";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/");
  if (!env.allowSignup) return <Notice>Sign-up is turned off on this server. Ask the administrator for an account.</Notice>;
  return <AuthForm mode="signup" action={signup} allowSignup />;
}
