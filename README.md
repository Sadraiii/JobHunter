# Jobhunter

A personal job search and application assistant for the Danish job market. It collects jobs, reads and scores each ad against your real profile, and helps you write natural, personal Danish applications (ansøgninger). You stay in control: nothing is ever sent on your behalf.

## What it does

- **Profile.** Upload a CV (PDF or Word) and previous applications. The CV is turned into a structured profile that you review before anything is saved. Work experience, education, courses, skills, languages, strengths and achievements are all editable. This profile is the only source of facts the AI may use.
- **Search.** Save several search profiles (titles, keywords, industries, locations, commute distance, work mode, hours, contract type, salary, experience, education, languages, start date, positive and negative keywords). Run them by hand or on a schedule, watch live progress, stop a run, and look back at earlier runs.
- **Sources.** Jobindex is searched automatically through its public RSS search feeds. Indeed is *assisted*: the app opens your searches on Indeed in your browser and you import the jobs you like. Any other job ad can be imported from a link. Every job shows where it came from and links to the original ad.
- **Deduplication.** Jobs are unique per user by canonical URL (tracking parameters removed) and by a fingerprint of title, employer and town, so the same job from two searches or two sources appears once.
- **Analysis.** Each ad is read in full and compared with your profile: what the employer needs, the real responsibilities, required vs. preferred qualifications (each marked met, partly, not met or unknown, with evidence), experience and language requirements, personal qualities, whether it's realistic, challenges and attractions. You get a 0–100 score with a breakdown and a plain-language explanation.
- **Writing.** Applications are written in three steps: a plan (employer needs, true connections to your profile, honest gaps, a distinctive angle, questions about missing information, CV suggestions), a draft in Danish, and an editorial review that removes unsupported claims, clichés and AI-sounding phrasing. Six styles, including a custom one. Edit directly, rewrite a selected paragraph, regenerate the introduction, make it more personal, more confident, shorter or more creative, improve the Danish, or give your own instruction. Every change is versioned. Copy, or download as PDF or Word.
- **Tracking.** Statuses from *New opportunity* to *Offer received*, notes, reminders and a timeline per job. You approve an application, send it yourself, then mark it as applied.
- **Overview.** Real counts only: jobs discovered, analysed, relevant, high match, applications written, in progress, saved; last search status and any source errors; due reminders and updates.

## How job sources are accessed

| Source | Method | Why |
|---|---|---|
| Jobindex | Public RSS search feeds (`jobsoegning.rss`), up to 2 pages per job title, one request every 3 s, identifying User-Agent | Jobindex publishes RSS for searches. Before *every* request the app reads the site's `robots.txt` and skips anything it disallows. 403/429 responses or bot checks mark the source as unavailable; the app never tries to get around them. |
| Indeed | Not contacted. Search links open in your browser; you import jobs by pasting link + text | Indeed has no public job search API, its `robots.txt` disallows automated access to job pages and feeds (`/viewjob`, `/m/viewjob`, `/rss`), and it uses bot protection. |
| Any other site | Import from a link. If you don't paste the text, the page is fetched once, only if that site's `robots.txt` allows it | |

**Verify on your machine:** `npm run check:sources` reads Jobindex's robots.txt and fetches one feed page from wherever you run the app. The development sandbox this was built in could not reach jobindex.dk, so the Jobindex connector was tested against a recorded feed format, not the live site. Run this check once before relying on it.

New sources are added in `lib/sources/` by implementing the `JobSourceConnector` interface and registering it in `lib/sources/registry.ts`.

## Privacy and security

- Accounts with bcrypt-hashed passwords; session tokens are random, stored only as SHA-256 hashes, sent as `HttpOnly`, `SameSite=Lax` cookies. Login attempts are rate limited.
- Every query is scoped to the signed-in user; other users' jobs, documents and applications show as not found.
- Uploads are checked by content (real PDF or DOCX only, max 10 MB), stored outside the web root under random names, and only ever downloaded, never rendered inline.
- API keys live only in server environment variables.
- Job ads and documents are treated as untrusted data: HTML is stripped, control and bidi characters are removed, and the text reaches the model inside tagged blocks that the system prompts say to treat as data only. The model has no tools, so text in an ad can't make it fetch, send or reveal anything.
- Settings has data deletion: demo data, all jobs and searches, or the whole account including uploaded files.

## Running it

Requirements: Node 20.9+ and PostgreSQL 14+ (or Docker).

```bash
cp .env.example .env          # then fill in DATABASE_URL and ANTHROPIC_API_KEY (or use Bedrock, below)
npm install
npx prisma migrate deploy     # create the tables
npm run db:seed               # register sources (and optionally create the account / demo jobs)
npm run build && npm start    # http://localhost:3000
```

For development: `npm run dev`.

The background worker (searches, analyses, CV reading, writing, schedules, reminders) runs inside the web server by default. To run it separately, set `RUN_WORKER_IN_PROCESS=false` and start `npm run worker`.

### Docker

```bash
cp .env.example .env          # fill in ANTHROPIC_API_KEY and, optionally, SEED_USER_*
docker compose up -d --build  # http://localhost:3000
```

### Credentials you need

| Variable | Needed for | Where to get it |
|---|---|---|
| `DATABASE_URL` | Everything | Your PostgreSQL server |
| `ANTHROPIC_API_KEY` | Job analysis, CV reading, application writing, the assistant | console.anthropic.com → API keys |
| or `AI_PROVIDER=bedrock` + AWS credentials | The same, through Claude on Amazon Bedrock | An AWS account with Anthropic model access in Bedrock |

Without AI set up the app still collects, deduplicates, filters and tracks jobs, extracts CV text and exports applications; analysis and writing show a clear message instead.

The model defaults to `claude-opus-5-5` (`ANTHROPIC_MODEL`). Requests use server-side refusal fallbacks. `MAX_ANALYSES_PER_RUN` (default 25) caps AI cost per search.

### Using Claude on Amazon Bedrock

Set `AI_PROVIDER=bedrock` to send every AI call to Amazon Bedrock instead of the Anthropic API. No Anthropic key is needed; requests are signed with AWS credentials from the default AWS chain:

1. In the Bedrock console, enable access to Anthropic's Claude models for your account (a one-time use-case form).
2. Locally, sign in with `aws login --profile <name>` and set `AWS_PROFILE=<name>`. On AWS, give the instance or task role `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` instead.
3. Set `AWS_REGION` (default `eu-north-1`) and, if needed, `BEDROCK_MODEL` (default `eu.anthropic.claude-opus-5-5`, an EU inference profile).

On Bedrock, a declined request is retried on `BEDROCK_FALLBACK_MODEL` by the SDK's refusal-fallback middleware.

### Assistant and MCP server

The **Assistant** page answers questions about your jobs, match scores, applications, reminders and profile. It uses JobHunter's own MCP server (`lib/mcp/server.ts`), which exposes that data as read-only tools scoped to the signed-in user.

The same server can be used by MCP clients on your machine, such as Claude Code:

```bash
claude mcp add jobhunter -e MCP_USER_EMAIL=you@example.com -- npm run --silent --prefix /path/to/JobHunter mcp
```

After creating Samar's account, set `ALLOW_SIGNUP=false`.

## Deploying

The app needs a long-running Node process (for the worker and schedules) and a persistent disk for uploads, so use a host that runs containers or servers rather than serverless functions:

- **A small VPS** (Hetzner, DigitalOcean, etc.) with `docker compose up -d` behind a TLS reverse proxy such as Caddy.
- **Railway, Render or Fly.io**: deploy the Dockerfile, add a managed PostgreSQL, mount a volume at `/data/storage`, and set the environment variables.

Set `APP_URL` to the public URL and keep the database and storage volume backed up; they contain personal data.

## Tests

```bash
createdb jobhunter_test
DATABASE_URL=postgresql://localhost/jobhunter_test npx prisma migrate deploy
npm test
```

The tests cover text cleaning, URL canonicalisation and fingerprints, Danish place lookup and commute estimates, Jobindex RSS parsing, the robots.txt guard, Indeed never being contacted, filters, schedules (CET/CEST), upload type sniffing, PDF/DOCX export, and a full pipeline run (search → dedupe → full-text → analysis → writing → revision) against a real database with the AI and network mocked.

## Known limitations

- The Jobindex connector has not been run against the live site yet (see *Verify on your machine*). If Jobindex's robots.txt disallows the feed, Jobindex will show as unavailable and you can still import jobs by link.
- Indeed can't be searched automatically; that's by design.
- Some full ads on Jobindex live on employer sites; when those sites disallow automated access, the analysis uses the shorter feed text and says so. You can paste the full text on the job page.
- Commute distance is an estimate from a built-in list of Danish towns (straight line × 1.25). Unknown towns are left unscored rather than guessed.
- Notifications are in-app only (no email or push).
- Scanned PDFs without a text layer can't be read; upload a Word version instead.
- The interface is in English; applications are written in Danish.
