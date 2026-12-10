"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refreshes server data every few seconds while `active` is true. */
export function AutoRefresh({ active, every = 4000 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [active, every, router]);
  return null;
}
