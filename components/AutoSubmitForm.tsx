"use client";

import type { ComponentProps } from "react";

/** A GET form that submits itself whenever a control changes. */
export function AutoSubmitForm(props: ComponentProps<"form">) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const target = e.target as unknown as HTMLInputElement;
        if (target.type === "text" || target.type === "search") return; // text fields submit on Enter
        e.currentTarget.requestSubmit();
      }}
    />
  );
}
