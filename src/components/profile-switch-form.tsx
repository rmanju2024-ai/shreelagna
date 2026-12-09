"use client";

import { useFormStatus } from "react-dom";
import { setActiveProfile } from "@/app/app/profiles/actions";
import { startNavProgress } from "@/lib/nav/progress";

function SwitchSubmit({
  label,
  pendingLabel,
  className,
}: {
  label: string;
  pendingLabel: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

/** Home / shared Switch control — shows progress while the active profile changes. */
export function ProfileSwitchForm({
  profileId,
  next,
  className,
  label = "Switch",
  pendingLabel = "Switching…",
}: {
  profileId: string;
  next: string;
  className?: string;
  label?: string;
  pendingLabel?: string;
}) {
  return (
    <form
      action={setActiveProfile}
      data-nav-progress=""
      onSubmit={() => startNavProgress()}
    >
      <input type="hidden" name="id" value={profileId} />
      <input type="hidden" name="next" value={next} />
      <SwitchSubmit label={label} pendingLabel={pendingLabel} className={className} />
    </form>
  );
}
