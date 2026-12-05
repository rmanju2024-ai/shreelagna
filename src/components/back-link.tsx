"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { discoverResultsReturnHref, dismissTo } from "@/lib/ui/dismiss";

/** Closes the current overlay or page: history back when possible, otherwise the fallback. */
export function BackLink({ fallback, className, children }: { fallback: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <a
      href={fallback}
      className={className}
      onClick={(event) => {
        // A saved results URL is exact, even from a new tab or after signing in.
        if (discoverResultsReturnHref(fallback)) return;
        event.preventDefault();
        dismissTo(router, fallback);
      }}
    >
      {children}
    </a>
  );
}
