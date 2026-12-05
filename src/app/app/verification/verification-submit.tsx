"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function VerificationSubmit({ className, children, pendingLabel }: {
  className: string;
  children: ReactNode;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}
