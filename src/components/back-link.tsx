"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { discoverResultsReturnHref, dismissTo } from "@/lib/ui/dismiss";

/** Closes the current overlay or page: history back when possible, otherwise the fallback. */
export function BackLink({
  fallback,
  className,
  children,
  preferFallback = false,
}: {
  fallback: string;
  className?: string;
  children: ReactNode;
  /** Skip history.back — always leave to fallback (section-edit stacks). */
  preferFallback?: boolean;
}) {
  const router = useRouter();
  return (
    <a
      href={fallback}
      className={className}
      onClick={(event) => {
        // Full document navigation for Discover results — soft replace is intercepted as id "results".
        if (discoverResultsReturnHref(fallback)) return;
        event.preventDefault();
        dismissTo(router, fallback, { preferFallback });
      }}
    >
      {children}
    </a>
  );
}
