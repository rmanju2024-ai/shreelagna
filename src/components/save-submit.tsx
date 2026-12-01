"use client";

import { useEffect, useRef, useState } from "react";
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
  const ran = useRef(false);

  useEffect(() => {
    if (pending) {
      ran.current = true;
      setSaved(false);
      return;
    }
    if (!ran.current) return;
    ran.current = false;
    setSaved(true);
  }, [pending]);

  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? "Saving…" : saved ? "Saved" : label}
    </button>
  );
}
