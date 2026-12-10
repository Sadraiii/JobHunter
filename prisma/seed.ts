// `npm run db:seed`
// - Registers the job sources.
// - Creates the account in SEED_USER_EMAIL / SEED_USER_PASSWORD if it doesn't exist.
// - With SEED_DEMO_JOBS=true, adds a few clearly labelled, fictional demo listings.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ensureSourceRows } from "../lib/sources/registry";
import { canonicalUrl, fingerprint } from "../lib/text";

const db = new PrismaClient();

const DEMO = [
  {
    title: "Administrativ koordinator til tandklinik",
    company: "Nordlys Tandklinik (fiktiv)",
    location: "2500 Valby",
    employmentType: "Fuldtid",
    text: `DEMO-OPSLAG – fiktivt, til afprøvning af Jobhunter.

Vi søger en administrativ koordinator, der kan holde styr på patientbookinger, besvare telefoner og mails og sørge for, at klinikkens hverdag hænger sammen.

Dine opgaver
• Booking og ombooking af patienter i vores bookingsystem
• Telefon- og mailbetjening
• Fakturering og opfølgning på betalinger
• Bestilling af materialer og koordinering med leverandører

Vi forventer
• Erfaring med administrativt arbejde, gerne fra sundhedssektoren
• Flydende dansk i skrift og tale
• Gode IT-kompetencer, herunder Office-pakken
• Det er en fordel, hvis du kender til tandlægesystemet Plandent

Vi tilbyder en fast stilling på 37 timer om ugen i et venligt team på 12 personer.`,
  },
  {
    title: "Receptionist – deltid",
    company: "Havnehuset Kontorfællesskab (fiktiv)",
    location: "2150 Nordhavn",
    employmentType: "Deltid",
    text: `DEMO-OPSLAG – fiktivt, til afprøvning af Jobhunter.

Som receptionist er du det første ansigt, vores 40 medlemsvirksomheder og deres gæster møder. Du tager imod gæster, håndterer mødelokalebookinger og holder styr på post og pakker.

Vi søger dig, der
• har erfaring fra reception, kundeservice eller lignende
• taler og skriver dansk og engelsk
• er god til at bevare overblikket, når der sker mange ting på én gang

Arbejdstid: 25 timer om ugen, mandag–fredag 8–13.`,
  },
  {
    title: "HR-assistent til barselsvikariat",
    company: "Grøn Logistik A/S (fiktiv)",
    location: "2605 Brøndby",
    employmentType: "Barselsvikariat",
    text: `DEMO-OPSLAG – fiktivt, til afprøvning af Jobhunter.

Vi søger en HR-assistent til et 12 måneders barselsvikariat. Du skal understøtte HR-teamet med ansættelser, kontrakter, onboarding og personaleadministration.

Krav
• Relevant uddannelse inden for HR eller kontor
• Erfaring med personaleadministration
• Erfaring med lønsystemet SD Løn er et krav

Det er en fordel, hvis du har erfaring med rekruttering.`,
  },
];

async function main() {
  await ensureSourceRows(db);
  console.log("✓ job sources registered");

  const email = process.env.SEED_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_USER_PASSWORD;
  let userId: string | undefined;
  if (email && password) {
    if (password.length < 10) throw new Error("SEED_USER_PASSWORD must be at least 10 characters");
    const name = process.env.SEED_USER_NAME || "Samar";
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      userId = existing.id;
      console.log(`✓ user ${email} already exists`);
    } else {
      const u = await db.user.create({
        data: { email, name, passwordHash: await bcrypt.hash(password, 12), profile: { create: { fullName: name, email } } },
      });
      userId = u.id;
      console.log(`✓ created user ${email}`);
    }
  }

  if (process.env.SEED_DEMO_JOBS === "true") {
    if (!userId) {
      const first = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
      userId = first?.id;
    }
    if (!userId) throw new Error("Create an account first (sign up, or set SEED_USER_EMAIL/SEED_USER_PASSWORD).");
    for (const [i, d] of DEMO.entries()) {
      const url = `https://example.com/jobhunter-demo/${i + 1}`;
      await db.jobListing.upsert({
        where: { userId_canonicalUrl: { userId, canonicalUrl: canonicalUrl(url) } },
        update: {},
        create: {
          userId,
          sourceId: "demo",
          url,
          canonicalUrl: canonicalUrl(url),
          fingerprint: fingerprint(d.title, d.company, d.location),
          title: d.title,
          company: d.company,
          location: d.location,
          employmentType: d.employmentType,
          isDemo: true,
          postedAt: new Date(Date.now() - (i + 1) * 86400_000),
          description: { create: { text: d.text, isComplete: true, fetchedFrom: "demo" } },
          events: { create: { userId, type: "discovered", message: "Added as demo data" } },
        },
      });
    }
    console.log(`✓ ${DEMO.length} demo listings (labelled “Demo data”, removable in Settings)`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
