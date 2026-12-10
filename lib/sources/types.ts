import type { SearchProfile } from "@prisma/client";

/** A listing as returned by a source, before deduplication. */
export type RawListing = {
  sourceId: string;
  externalId?: string;
  url: string;
  title: string;
  company?: string;
  location?: string;
  postedAt?: Date;
  employmentType?: string;
  category?: string;
  /** Teaser or full text, plain text (already stripped of HTML). */
  description?: string;
  descriptionIsComplete?: boolean;
};

export type SourceContext = {
  log: (message: string, level?: "info" | "warn" | "error") => Promise<void>;
  isCancelled: () => Promise<boolean>;
};

export interface JobSourceConnector {
  id: string;
  name: string;
  homepage: string;
  accessMethod: string;
  /** Automated sources can be searched by the engine. Assisted sources can't. */
  automated: boolean;
  /** One-paragraph explanation shown in Settings and on the search page. */
  policyNote: string;
  search?(profile: SearchProfile, ctx: SourceContext): Promise<RawListing[]>;
  /** Fetch the full ad text for a listing, when the source permits it. */
  fetchFullText?(url: string): Promise<{ text: string; finalUrl: string } | null>;
  /** Links that open the same search on the source's own website, in the user's browser. */
  browserSearchLinks?(profile: SearchProfile): { label: string; url: string }[];
}
