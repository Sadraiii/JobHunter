import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { AssistantChat } from "@/components/AssistantChat";
import { Notice, PageHeader } from "@/components/ui";

export const metadata = { title: "Assistant" };

export default async function AssistantPage() {
  await requireUser();
  return (
    <>
      <PageHeader
        title="Assistant"
        description="Ask about your jobs, match scores, applications, reminders and profile. Answers come from what's in JobHunter."
      />
      {!env.aiConfigured && (
        <Notice className="mb-6">
          The assistant needs AI set up on the server. See <Link className="link" href="/settings">Settings</Link>.
        </Notice>
      )}
      <AssistantChat enabled={env.aiConfigured} />
    </>
  );
}
