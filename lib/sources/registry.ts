import { indeed } from "./indeed";
import { jobindex } from "./jobindex";
import { manual } from "./manual";
import type { JobSourceConnector } from "./types";

// Add new sources here. A connector only needs an id, a name and either a
// `search` implementation (automated) or `browserSearchLinks` (assisted).
export const connectors: Record<string, JobSourceConnector> = {
  jobindex,
  indeed,
  manual,
};

export const demoSource = {
  id: "demo",
  name: "Demo data",
  homepage: "",
  accessMethod: "Sample listings for trying the app",
};

export function getConnector(id: string) {
  return connectors[id];
}

export const searchableSources = Object.values(connectors).filter((c) => c.automated || c.browserSearchLinks);

export async function ensureSourceRows(db: import("@prisma/client").PrismaClient) {
  const rows = [...Object.values(connectors), demoSource];
  for (const c of rows) {
    await db.jobSource.upsert({
      where: { id: c.id },
      create: { id: c.id, name: c.name, homepage: c.homepage, accessMethod: c.accessMethod },
      update: { name: c.name, homepage: c.homepage, accessMethod: c.accessMethod },
    });
  }
}
