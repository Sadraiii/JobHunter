import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CONTRACTS, HOURS, WORK_MODES } from "@/lib/labels";
import { deleteSearchProfile, saveSearchProfile } from "@/app/actions/search";
import { Button, Checkbox, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";

export const metadata = { title: "Search profile" };

export default async function EditProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const isNew = id === "new";
  const p = isNew ? null : await db.searchProfile.findFirst({ where: { id, userId: user.id } });
  if (!isNew && !p) notFound();
  const home = p?.homeLocation ?? (await db.userProfile.findUnique({ where: { userId: user.id } }))?.city ?? "";
  const list = (v?: string[]) => (v ?? []).join(", ");

  return (
    <>
      <PageHeader
        title={isNew ? "New search profile" : p!.name}
        description="Separate several values with commas. Only the job titles are needed; everything else refines the results and the match scores."
        actions={<Link href="/search" className="link text-ink-2">Cancel</Link>}
      />
      <form action={saveSearchProfile} className="max-w-3xl space-y-10">
        <input type="hidden" name="id" value={p?.id ?? ""} />

        <fieldset className="space-y-5">
          <legend className="h-section mb-4">What</legend>
          <Field label="Profile name">
            <Input name="name" required defaultValue={p?.name ?? ""} placeholder="Administration in Copenhagen" />
          </Field>
          <Field label="Job titles and positions" hint="Each title becomes its own search. E.g. Administrativ medarbejder, Receptionist, Kontorassistent, HR-assistent">
            <Textarea name="titles" rows={2} defaultValue={list(p?.titles)} required />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Keywords" hint="Skills or terms that describe the work.">
              <Input name="keywords" defaultValue={list(p?.keywords)} placeholder="kundeservice, koordinering" />
            </Field>
            <Field label="Industries and sectors">
              <Input name="industries" defaultValue={list(p?.industries)} placeholder="Sundhed, Offentlig, Uddannelse" />
            </Field>
            <Field label="Positive keywords" hint="Listings mentioning these are analysed first.">
              <Input name="positiveKeywords" defaultValue={list(p?.positiveKeywords)} />
            </Field>
            <Field label="Negative keywords" hint="Listings containing these are skipped.">
              <Input name="negativeKeywords" defaultValue={list(p?.negativeKeywords)} placeholder="sælger, provision, weekend" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="h-section mb-4">Where</legend>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Locations" className="sm:col-span-3" hint="Cities or areas in Denmark.">
              <Input name="locations" defaultValue={list(p?.locations)} placeholder="København, Frederiksberg" />
            </Field>
            <Field label="Home (for commuting)" className="sm:col-span-2">
              <Input name="homeLocation" defaultValue={home} placeholder="Valby" />
            </Field>
            <Field label="Max commute (km)" hint="Estimated, when the job's town is known.">
              <Input name="maxCommuteKm" type="number" min={1} max={500} defaultValue={p?.maxCommuteKm ?? ""} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <div className="space-y-2">
              <p className="text-[13px] font-medium">Work mode</p>
              <div className="flex gap-4">{WORK_MODES.map(([v, l]) => <Checkbox key={v} name="workModes" value={v} label={l} defaultChecked={p?.workModes.includes(v)} />)}</div>
            </div>
            <div className="space-y-2">
              <p className="text-[13px] font-medium">Hours</p>
              <div className="flex gap-4">{HOURS.map(([v, l]) => <Checkbox key={v} name="hours" value={v} label={l} defaultChecked={p?.hours.includes(v)} />)}</div>
            </div>
            <div className="space-y-2">
              <p className="text-[13px] font-medium">Contract</p>
              <div className="flex gap-4">{CONTRACTS.map(([v, l]) => <Checkbox key={v} name="contractTypes" value={v} label={l} defaultChecked={p?.contractTypes.includes(v)} />)}</div>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="h-section mb-4">You</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Experience level">
              <Select name="experienceLevel" defaultValue={p?.experienceLevel ?? ""}>
                <option value="">Any</option>
                <option>Entry level / new graduate</option>
                <option>Some experience (1–3 years)</option>
                <option>Experienced (3–7 years)</option>
                <option>Senior (7+ years)</option>
              </Select>
            </Field>
            <Field label="Education requirements you meet">
              <Input name="educationLevel" defaultValue={p?.educationLevel ?? ""} placeholder="Kontoruddannelse, bachelor" />
            </Field>
            <Field label="Working languages">
              <Input name="languages" defaultValue={list(p?.languages)} placeholder="Dansk, Engelsk" />
            </Field>
            <Field label="Earliest start date">
              <Input name="startDate" defaultValue={p?.startDate ?? ""} placeholder="Straks / 1. februar" />
            </Field>
            <Field label="Salary expectation (DKK / month)" hint="Optional. Used only in the match analysis.">
              <Input name="salaryMin" type="number" min={0} step={500} defaultValue={p?.salaryMin ?? ""} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="h-section mb-4">How</legend>
          <div className="space-y-2">
            <p className="text-[13px] font-medium">Sources</p>
            <div className="flex flex-col gap-2">
              <Checkbox name="sources" value="jobindex" label="Jobindex (searched automatically through its RSS feeds)" defaultChecked={p ? p.sources.includes("jobindex") : true} />
              <Checkbox name="sources" value="indeed" label="Indeed (assisted: search links that open in your browser)" defaultChecked={p ? p.sources.includes("indeed") : true} />
            </div>
          </div>
          <Checkbox name="autoAnalyse" label="Analyse new jobs automatically after each search" defaultChecked={p?.autoAnalyse ?? true} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Run automatically">
              <Select name="schedule" defaultValue={p?.schedule ?? "OFF"}>
                <option value="OFF">No, only when I start it</option>
                <option value="DAILY">Every day</option>
                <option value="TWICE_DAILY">Twice a day</option>
                <option value="WEEKLY">Once a week</option>
              </Select>
            </Field>
            <Field label="At (hour, Danish time)">
              <Select name="scheduleHour" defaultValue={String(p?.scheduleHour ?? 7)}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
                ))}
              </Select>
            </Field>
          </div>
        </fieldset>

        <div className="flex items-center justify-between border-t border-line pt-6">
          <Button variant="primary">{isNew ? "Create profile" : "Save changes"}</Button>
          {!isNew && (
            <Button formAction={deleteSearchProfile.bind(null, p!.id)} variant="danger" formNoValidate>
              Delete profile
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
