import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod/v4";
import { db } from "../db";
import { untrusted } from "../ai/client";

// JobHunter's MCP server. It exposes one user's jobs, profile, applications
// and reminders as read-only tools. The in-app assistant talks to it in
// process (lib/ai/assistant.ts); `npm run mcp` serves it over stdio for MCP
// clients such as Claude Code (scripts/mcp.ts).
//
// Every tool is scoped to `userId`; nothing here can reach another user's data.
// Text that came from the web (job ads) is wrapped as untrusted data.

const STATUSES = ["NEW", "INTERESTED", "APPLICATION_GENERATED", "READY_TO_APPLY", "APPLIED", "INTERVIEW", "REJECTED", "FOLLOW_UP", "OFFER"] as const;

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const notFound = (what: string) => ({ content: [{ type: "text" as const, text: `${what} not found.` }], isError: true });
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export function createJobHunterMcpServer(userId: string) {
  const server = new McpServer({ name: "jobhunter", version: "0.1.0" });
  const readOnly = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    "get_profile",
    {
      title: "Get profile",
      description: "The job seeker's profile: summary, strengths, preferences, work experience, education, skills and languages.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          name: true,
          profile: { select: { fullName: true, headline: true, city: true, summary: true, strengths: true, achievements: true, careerPreferences: true, thingsToAvoid: true } },
          experiences: { select: { title: true, employer: true, startDate: true, endDate: true, description: true, highlights: true } },
          educations: { select: { degree: true, institution: true, field: true, endDate: true } },
          skills: { select: { name: true, level: true } },
          languages: { select: { language: true, spoken: true, written: true } },
        },
      });
      return user ? json(user) : notFound("Profile");
    },
  );

  server.registerTool(
    "search_jobs",
    {
      title: "Search jobs",
      description:
        "List job listings the app has collected, best match first. Filter by free text (title, company, location), status, saved only and minimum match score (0-100). Returns ids for get_job.",
      inputSchema: {
        query: z.string().max(200).optional().describe("Words to match in title, company or location"),
        status: z.enum(STATUSES).optional(),
        savedOnly: z.boolean().optional(),
        minScore: z.number().int().min(0).max(100).optional(),
        includeDismissed: z.boolean().optional(),
        limit: z.number().int().min(1).max(50).optional().describe("Default 15"),
      },
      annotations: readOnly,
    },
    async ({ query, status, savedOnly, minScore, includeDismissed, limit }) => {
      const q = query?.trim();
      const jobs = await db.jobListing.findMany({
        where: {
          userId,
          ...(includeDismissed ? {} : { isDismissed: false }),
          ...(status ? { status } : {}),
          ...(savedOnly ? { isSaved: true } : {}),
          ...(minScore != null ? { matchScore: { gte: minScore } } : {}),
          ...(q
            ? { OR: ["title", "company", "location"].map((f) => ({ [f]: { contains: q, mode: "insensitive" as const } })) }
            : {}),
        },
        orderBy: [{ matchScore: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }],
        take: limit ?? 15,
        select: { id: true, title: true, company: true, location: true, matchScore: true, matchSummary: true, status: true, isSaved: true, deadline: true, distanceKm: true, firstSeenAt: true, url: true, isDemo: true },
      });
      return json(jobs.map((j) => ({ ...j, firstSeenAt: day(j.firstSeenAt) })));
    },
  );

  server.registerTool(
    "get_job",
    {
      title: "Get job",
      description: "Full details for one job: the listing, the latest match analysis, the ad text, notes and applications written for it.",
      inputSchema: { jobId: z.string().min(1).max(64) },
      annotations: readOnly,
    },
    async ({ jobId }) => {
      const job = await db.jobListing.findFirst({
        where: { id: jobId, userId },
        include: {
          description: { select: { text: true, isComplete: true } },
          analyses: { orderBy: { createdAt: "desc" }, take: 1 },
          notes: { select: { body: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 },
          applications: { select: { id: true, style: true, createdAt: true, approvedAt: true }, orderBy: { createdAt: "desc" } },
        },
      });
      if (!job) return notFound("Job");
      const { description, analyses, ...rest } = job;
      const a = analyses[0];
      return json({
        ...rest,
        analysis: a
          ? { score: a.score, headline: a.headline, explanation: a.explanation, breakdown: a.breakdown, requiredQualifications: a.requiredQualifications, challenges: a.challenges, attractions: a.attractions, realistic: a.realistic, realisticReason: a.realisticReason }
          : null,
        adText: description ? untrusted("job_ad", description.text.slice(0, 12000)) : null,
        adTextIsComplete: description?.isComplete ?? false,
      });
    },
  );

  server.registerTool(
    "list_applications",
    {
      title: "List applications",
      description: "Applications written in the app, newest first, with the job they are for and whether they were approved.",
      inputSchema: { limit: z.number().int().min(1).max(50).optional() },
      annotations: readOnly,
    },
    async ({ limit }) => {
      const apps = await db.generatedApplication.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: limit ?? 20,
        select: { id: true, style: true, createdAt: true, approvedAt: true, content: true, job: { select: { id: true, title: true, company: true, status: true } } },
      });
      return json(apps.map(({ content, ...a }) => ({ ...a, createdAt: day(a.createdAt), approvedAt: day(a.approvedAt), preview: content.slice(0, 300) })));
    },
  );

  server.registerTool(
    "get_application",
    {
      title: "Get application",
      description: "The full text of one written application.",
      inputSchema: { applicationId: z.string().min(1).max(64) },
      annotations: readOnly,
    },
    async ({ applicationId }) => {
      const app = await db.generatedApplication.findFirst({
        where: { id: applicationId, userId },
        select: { id: true, style: true, content: true, createdAt: true, approvedAt: true, job: { select: { id: true, title: true, company: true } } },
      });
      return app ? json(app) : notFound("Application");
    },
  );

  server.registerTool(
    "list_reminders",
    {
      title: "List reminders",
      description: "Open reminders (follow-ups, deadlines), soonest first.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => {
      const reminders = await db.reminder.findMany({
        where: { userId, doneAt: null },
        orderBy: { dueAt: "asc" },
        take: 30,
        select: { title: true, dueAt: true, job: { select: { id: true, title: true, company: true } } },
      });
      return json(reminders.map((r) => ({ ...r, dueAt: day(r.dueAt) })));
    },
  );

  return server;
}
