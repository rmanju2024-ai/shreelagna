"use client";

import { useFormStatus } from "react-dom";

export function ListActionButton({ label, busy, name }: {
  label: string;
  busy: string;
  name: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="list-card-btn min-h-[44px]!" aria-label={name} disabled={pending}>
      {pending ? busy : label}
    </button>
  );
}
