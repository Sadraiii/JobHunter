import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { relTime } from "@/lib/labels";
import { connectors } from "@/lib/sources/registry";
import { deleteAccount, deleteAllJobs, deleteDemoData } from "@/app/actions/settings";
import { PasswordForm } from "@/components/PasswordForm";
import { Button, Input, Notice, PageHeader, Section, Tag } from "@/components/ui";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const [sources, demo, counts, failedTasks] = await Promise.all([
    db.jobSource.findMany({ orderBy: { id: "asc" } }),
    db.jobListing.count({ where: { userId: user.id, isDemo: true } }),
    Promise.all([
      db.jobListing.count({ where: { userId: user.id } }),
      db.document.count({ where: { userId: user.id } }),
      db.generatedApplication.count({ where: { userId: user.id } }),
    ]),
    db.backgroundJob.findMany({ where: { userId: user.id, status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 5 }),
  ]);

  return (
    <>
      <PageHeader title="Settings" />

      <Section title="AI">
        <div className="flex items-start justify-between gap-6 border-y border-line py-4">
          <div>
            <p className="font-medium">{env.aiProvider === "bedrock" ? "Claude on Amazon Bedrock" : "Anthropic API"}</p>
            <p className="mt-0.5 max-w-xl text-[13.5px] text-ink-2">
              Used to analyse job ads, read your CV, write applications and power the assistant. {env.aiProvider === "bedrock" ? <>Calls are signed with the server's AWS credentials (<code className="text-[12.5px]">AWS_PROFILE</code>), which never reach the browser.</> : <>The key lives only on the server, in the <code className="text-[12.5px]">ANTHROPIC_API_KEY</code> environment variable, and is never sent to the browser.</>}
            </p>
            <p className="mt-1 text-[12.5px] text-ink-3">Model: {env.aiModel}</p>
          </div>
          {env.aiConfigured ? <Tag tone="accent">Configured</Tag> : <Tag tone="rust">Missing</Tag>}
        </div>
        {!env.aiConfigured && (
          <Notice className="mt-4">
            To turn on analysis and writing: add <code>ANTHROPIC_API_KEY=…</code> to the server's <code>.env</code> file, or set <code>AI_PROVIDER=bedrock</code> and <code>AWS_PROFILE=…</code> to use Claude on Amazon Bedrock. Then restart the app.
          </Notice>
        )}
        {failedTasks.length > 0 && (
          <div className="mt-4 text-[13px]">
            <p className="mb-1 text-ink-2">Recent background errors:</p>
            <ul className="space-y-1 text-rust">
              {failedTasks.map((t) => (
                <li key={t.id}>
                  {t.type.replace(/_/g, " ")}: {t.lastError} <span className="text-ink-3">({relTime(t.updatedAt)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Job sources">
        <ul className="divide-y divide-line border-y border-line">
          {sources
            .filter((s) => s.id in connectors)
            .map((s) => (
              <li key={s.id} className="py-4">
                <div className="flex items-center justify-between gap-4">
                  <p className="font-medium">{s.name}</p>
                  {s.lastStatus === "ok" ? <Tag tone="accent">Working</Tag> : s.lastStatus === "blocked" ? <Tag tone="rust">Unavailable</Tag> : s.lastStatus === "error" ? <Tag tone="amber">Error</Tag> : <Tag>{connectors[s.id].automated ? "Not used yet" : "Assisted"}</Tag>}
                </div>
                <p className="mt-1 max-w-2xl text-[13.5px] text-ink-2">{connectors[s.id].policyNote}</p>
                {s.lastCheckedAt && (
                  <p className="mt-1 text-[12.5px] text-ink-3">
                    Last used {relTime(s.lastCheckedAt)}
                    {s.lastMessage ? `: ${s.lastMessage}` : ""}
                  </p>
                )}
              </li>
            ))}
        </ul>
      </Section>

      <Section title="Account">
        <p className="mb-4 text-[13.5px] text-ink-2">
          Signed in as <span className="text-ink">{user.email}</span>
        </p>
        <PasswordForm />
      </Section>

      <Section title="Your data">
        <p className="mb-5 max-w-2xl text-[13.5px] text-ink-2">
          You have {counts[0]} jobs, {counts[1]} documents and {counts[2]} applications stored. Everything is kept in this app's own database and file storage, separate from other users.
        </p>
        <div className="space-y-6">
          {demo > 0 && (
            <form action={deleteDemoData} className="flex items-center justify-between gap-4 border-y border-line py-4">
              <div>
                <p className="font-medium">Remove demo data</p>
                <p className="text-[13.5px] text-ink-2">{demo} sample listings marked “Demo data”.</p>
              </div>
              <Button>Remove</Button>
            </form>
          )}
          <form action={deleteAllJobs} className="flex flex-col gap-3 border-y border-line py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Delete all jobs and searches</p>
              <p className="text-[13.5px] text-ink-2">Removes every job, analysis, application, note and search history. Your profile and documents stay.</p>
            </div>
            <div className="flex gap-2">
              <Input name="confirm" placeholder="Type DELETE" className="w-36" required pattern="DELETE" />
              <Button variant="danger">Delete</Button>
            </div>
          </form>
          <form action={deleteAccount} className="flex flex-col gap-3 border-y border-line py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-rust">Delete my account</p>
              <p className="text-[13.5px] text-ink-2">Permanently deletes your account, profile, uploaded files and everything else. This can't be undone.</p>
            </div>
            <div className="flex gap-2">
              <Input name="confirm" placeholder="Type DELETE MY ACCOUNT" className="w-52" required pattern="DELETE MY ACCOUNT" />
              <Button variant="danger">Delete</Button>
            </div>
          </form>
        </div>
      </Section>
    </>
  );
}
