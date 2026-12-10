import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SOURCE_LABELS, STATUS_LABELS, STATUS_ORDER } from "@/lib/labels";
import { JobCard } from "@/components/JobCard";
import { AutoSubmitForm } from "@/components/AutoSubmitForm";
import { ButtonLink, Empty, Input, PageHeader, Select, btn } from "@/components/ui";

export const metadata = { title: "Opportunities" };

type SP = Record<string, string | undefined>;
const PAGE = 40;

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const min = Number.parseInt(sp.min ?? "", 10);
  const days = Number.parseInt(sp.days ?? "", 10);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const show = sp.show ?? "active"; // active | dismissed | all

  const where: Prisma.JobListingWhereInput = { userId: user.id };
  if (show === "active") where.isDismissed = false;
  if (show === "dismissed") where.isDismissed = true;
  if (Number.isFinite(min) && min > 0) where.matchScore = { gte: min };
  if (sp.q) where.OR = [{ title: { contains: sp.q, mode: "insensitive" } }, { company: { contains: sp.q, mode: "insensitive" } }];
  if (sp.location) where.location = { contains: sp.location, mode: "insensitive" };
  if (sp.category) where.category = sp.category;
  if (sp.source) where.sourceId = sp.source;
  if (sp.status && sp.status in STATUS_LABELS) where.status = sp.status as keyof typeof STATUS_LABELS;
  if (sp.saved === "1") where.isSaved = true;
  if (sp.session) where.sessions = { some: { sessionId: sp.session } };
  if (Number.isFinite(days) && days > 0) {
    const since = new Date(Date.now() - days * 86400_000);
    where.AND = [{ OR: [{ postedAt: { gte: since } }, { postedAt: null, firstSeenAt: { gte: since } }] }];
  }

  const orderBy: Prisma.JobListingOrderByWithRelationInput[] =
    sp.sort === "newest"
      ? [{ postedAt: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }]
      : sp.sort === "oldest"
        ? [{ postedAt: { sort: "asc", nulls: "last" } }, { firstSeenAt: "asc" }]
        : [{ matchScore: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }];

  const [jobs, count, categories, totalAll] = await Promise.all([
    db.jobListing.findMany({ where, orderBy, take: PAGE, skip: (page - 1) * PAGE }),
    db.jobListing.count({ where }),
    db.jobListing.findMany({ where: { userId: user.id, category: { not: "" } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    db.jobListing.count({ where: { userId: user.id } }),
  ]);

  const qs = (patch: SP) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${u.toString()}`;
  };
  const filtersOn = ["min", "q", "location", "category", "source", "status", "saved", "days", "session"].some((k) => sp[k]) || show !== "active";

  return (
    <>
      <PageHeader title="Opportunities" description={`${count} job${count === 1 ? "" : "s"}${filtersOn ? " match your filters" : ""}.`} actions={<ButtonLink href="/search">Find more jobs</ButtonLink>} />

      <AutoSubmitForm className="mb-8 flex flex-wrap items-center gap-2 border-b border-line pb-6 [&_select]:w-auto [&_select]:max-w-full" method="get">
        <Input name="q" type="search" placeholder="Search title or company" defaultValue={sp.q ?? ""} className="min-w-[220px] flex-1 basis-full sm:basis-auto" />
        <Select name="min" defaultValue={sp.min ?? ""} aria-label="Minimum match">
          <option value="">Any match</option>
          <option value="40">40%+</option>
          <option value="55">55%+</option>
          <option value="65">65%+</option>
          <option value="75">75%+</option>
          <option value="85">85%+</option>
        </Select>
        <Input name="location" placeholder="Location" defaultValue={sp.location ?? ""} className="w-36" />
        <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.category}>{c.category}</option>
          ))}
        </Select>
        <Select name="source" defaultValue={sp.source ?? ""} aria-label="Source">
          <option value="">All sources</option>
          {Object.entries(SOURCE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
        <Select name="days" defaultValue={sp.days ?? ""} aria-label="Date">
          <option value="">Any date</option>
          <option value="1">Last 24 hours</option>
          <option value="3">Last 3 days</option>
          <option value="7">Last week</option>
          <option value="30">Last month</option>
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </Select>
        <Select name="sort" defaultValue={sp.sort ?? "relevance"} aria-label="Sort">
          <option value="relevance">Sort: relevance</option>
          <option value="newest">Sort: newest</option>
          <option value="oldest">Sort: oldest</option>
        </Select>
        <Select name="show" defaultValue={show} aria-label="Dismissed">
          <option value="active">Hide dismissed</option>
          <option value="dismissed">Only dismissed</option>
          <option value="all">Include dismissed</option>
        </Select>
        <Select name="saved" defaultValue={sp.saved ?? ""} aria-label="Saved">
          <option value="">Saved or not</option>
          <option value="1">Saved only</option>
        </Select>
        {sp.session && <input type="hidden" name="session" value={sp.session} />}
        <div className="flex items-center gap-3">
          <button className={btn("secondary", "md")}>Apply</button>
          {filtersOn && (
            <Link href="/opportunities" className="text-[13px] whitespace-nowrap text-ink-3 hover:text-ink">
              Clear
            </Link>
          )}
        </div>
      </AutoSubmitForm>

      {jobs.length ? (
        <div>{jobs.map((j) => <JobCard key={j.id} job={j} />)}</div>
      ) : totalAll ? (
        <Empty title="Nothing matches these filters" action={<ButtonLink href="/opportunities">Clear filters</ButtonLink>} />
      ) : (
        <Empty title="No jobs yet" action={<ButtonLink href="/search" variant="primary">Find jobs</ButtonLink>}>
          Run a search or import a job you found yourself. Everything Jobhunter finds will be listed here, with duplicates removed.
        </Empty>
      )}

      {count > PAGE && (
        <nav className="mt-8 flex items-center justify-between border-t border-line pt-5 text-[13.5px]">
          {page > 1 ? <Link className="link" href={qs({ page: String(page - 1) })}>Previous</Link> : <span />}
          <span className="num text-ink-3">
            Page {page} of {Math.ceil(count / PAGE)}
          </span>
          {page * PAGE < count ? <Link className="link" href={qs({ page: String(page + 1) })}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
