"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that answers: Saving… while the form runs, then Saved. */
export function SaveSubmit({
  label = "Save",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const [saved, setSaved] = useState(false);
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    setSaved(!pending);
  }

  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? "Saving…" : saved ? "Saved" : label}
    </button>
  );
}
