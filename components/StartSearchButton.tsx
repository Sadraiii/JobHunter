"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { startSearch } from "@/app/actions/search";
import { Button } from "./ui";

export function StartSearchButton({ profileId, disabled, label = "Start search" }: { profileId: string; disabled?: boolean; label?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      variant="primary"
      size="sm"
      disabled={pending || disabled}
      onClick={() =>
        start(async () => {
          await startSearch(profileId);
          router.refresh();
        })
      }
    >
      {pending ? "Starting…" : label}
    </Button>
  );
}
