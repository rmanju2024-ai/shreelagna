"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { assignDeskWork } from "@/app/desk/assign-actions";
import { slaChip, type QueueView } from "@/lib/desk/sla";
import { btnPrimary } from "@/lib/ui/classes";

export function QueueViewLinks({ path, view }: { path: string; view: QueueView }) {
  const items: { id: QueueView; label: string; hint: string }[] = [
    { id: "open", label: "Open", hint: "Still to be handled." },
    { id: "closed", label: "Closed", hint: "Finished." },
  ];
  const current = items.find((item) => item.id === view) ?? items[0];
  return (
    <div className="desk-queue-views">
      <p>
        {items.map((item) => (
          view === item.id ? (
            <span key={item.id} className="is-on" aria-current="page">{item.label}</span>
          ) : (
          <Link
            key={item.id}
            href={`${path}?view=${item.id}`}
            prefetch={false}
            scroll={false}
          >
            {item.label}
          </Link>
          )
        ))}
      </p>
      <small>{current.hint}</small>
    </div>
  );
}

export function AssignBar({
  kind,
  id,
  assignedTo,
  meId,
  onTaken,
}: {
  kind: "ticket" | "safety" | "verification" | "profile";
  id: string;
  assignedTo?: string | null;
  meId?: string | null;
  staff: { id: string; label: string }[];
  onTaken?: () => void;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "claimed" | "changed" | "failed">("idle");
  const mine = Boolean(meId && assignedTo && assignedTo === meId);
  if (mine) return <span className="desk-pill is-done">You have this</span>;
  return (
    <form
      className="desk-assign-bar"
      action={async (formData) => {
        setPhase("saving");
        try {
          const result = await assignDeskWork(formData);
          setPhase(result);
          if (result === "claimed") onTaken?.();
          if (result === "changed") router.refresh();
        } catch {
          setPhase("failed");
        }
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={btnPrimary} disabled={phase === "saving" || phase === "claimed" || phase === "changed"}>
        {phase === "saving" ? "Saving…" : phase === "claimed" ? "You have this" : "Take this"}
      </button>
      {phase === "changed" || phase === "failed" ? (
        <p className="desk-save-state" role="status">
          {phase === "changed" ? "This item is no longer available to take." : "Could not take this. Try again."}
        </p>
      ) : null}
    </form>
  );
}

export function SlaMark(props: {
  createdAt?: string | null;
  dueAt?: string | null;
  status?: string | null;
  assignedTo?: string | null;
}) {
  const chip = slaChip(props);
  return <span className={`desk-pill desk-sla is-${chip.tone}`}>{chip.label}</span>;
}
