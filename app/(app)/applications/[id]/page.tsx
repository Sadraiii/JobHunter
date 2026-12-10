import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, STATUS_LABELS } from "@/lib/labels";
import { STYLES } from "@/lib/ai/writingRules";
import { deleteApplication } from "@/app/actions/applications";
import { ApplicationEditor } from "@/components/ApplicationEditor";
import { Button, Section } from "@/components/ui";

export const metadata = { title: "Application" };

type Plan = { connections?: { need: string; evidence: string }[]; gaps?: { gap: string; handling: string }[]; angle?: string };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const app = await db.generatedApplication.findFirst({
    where: { id, userId: user.id },
    include: { job: true, versions: { orderBy: { createdAt: "desc" }, take: 30, select: { id: true, reason: true, createdAt: true } } },
  });
  if (!app) notFound();
  const plan = (app.plan ?? {}) as Plan;
  const questions = (Array.isArray(app.questions) ? app.questions : []) as string[];
  const cv = (Array.isArray(app.cvSuggestions) ? app.cvSuggestions : []) as { section: string; suggestion: string; reason: string }[];

  return (
    <>
      <div className="mb-6 text-[13px]">
        <Link href={`/opportunities/${app.jobId}`} className="text-ink-3 hover:text-ink">
          ← {app.job.title}
        </Link>
      </div>
      <header className="mb-6">
        <p className="h-section mb-2">Ansøgning</p>
        <h1 className="h-page">
          {app.job.title}
          {app.job.company && <span className="text-ink-3">, {app.job.company}</span>}
        </h1>
        <p className="mt-2 text-[13.5px] text-ink-2">
          {STYLES[app.style as keyof typeof STYLES]?.label ?? app.style} · written {fmtDate(app.createdAt, true)} · job status: {STATUS_LABELS[app.job.status]} ·{" "}
          <a href={app.job.url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1">
            original ad <ExternalLink size={11} />
          </a>
        </p>
      </header>

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <ApplicationEditor
            id={app.id}
            initial={app.content}
            approved={Boolean(app.approvedAt)}
            jobStatus={app.job.status}
            versions={app.versions.map((v) => ({ ...v, createdAt: v.createdAt.toISOString() }))}
          />
        </div>
        <aside className="mt-10 min-w-0 lg:mt-0">
          {questions.length > 0 && (
            <Section title="Questions for you">
              <p className="mb-3 text-[13px] text-ink-3">The writer didn't have this information, so it left it out rather than guess. Add it to your profile or the job notes and write again, or use your own instruction.</p>
              <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-ink-2 marker:text-ink-3">
                {questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </Section>
          )}
          {plan.angle && (
            <Section title="The angle">
              <p className="text-[13.5px] leading-relaxed text-ink-2">{plan.angle}</p>
            </Section>
          )}
          {plan.connections && plan.connections.length > 0 && (
            <Section title="What it builds on">
              <ul className="space-y-3 text-[13.5px]">
                {plan.connections.map((c, i) => (
                  <li key={i}>
                    <p className="text-ink">{c.need}</p>
                    <p className="text-ink-3">{c.evidence}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {plan.gaps && plan.gaps.length > 0 && (
            <Section title="Gaps, honestly">
              <ul className="space-y-3 text-[13.5px]">
                {plan.gaps.map((g, i) => (
                  <li key={i}>
                    <p className="text-ink">{g.gap}</p>
                    <p className="text-ink-3">{g.handling}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {cv.length > 0 && (
            <Section title="CV suggestions for this job">
              <ul className="space-y-3 text-[13.5px]">
                {cv.map((c, i) => (
                  <li key={i}>
                    <p className="text-[12px] font-medium tracking-wide text-ink-3 uppercase">{c.section}</p>
                    <p className="text-ink">{c.suggestion}</p>
                    <p className="text-ink-3">{c.reason}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <form action={deleteApplication.bind(null, app.id)}>
            <Button variant="ghost" size="sm" className="text-ink-3">
              Delete this application
            </Button>
          </form>
        </aside>
      </div>
    </>
  );
}
