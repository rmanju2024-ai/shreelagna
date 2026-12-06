"use client";

import { useEffect } from "react";

/** Break soft-nav intercept loops for reserved /browse sections. */
export function HardRedirect({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return null;
}
