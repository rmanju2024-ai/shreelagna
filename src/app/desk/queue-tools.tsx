"use client";

import Link from "next/link";
import { useState } from "react";
import { assignDeskWork } from "@/app/desk/assign-actions";
import { canClaimDeskWork, type DeskClaimKind } from "@/lib/desk/claim";
import { useSafeRouter } from "@/lib/nav/safe-router";
import { slaChip, type QueueView } from "@/lib/desk/sla";
import { btnPrimary, inputClass } from "@/lib/ui/classes";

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
  status,
  staff,
  admin = false,
  onTaken,
}: {
  kind: DeskClaimKind;
  id: string;
  assignedTo?: string | null;
  meId?: string | null;
  status?: string | null;
  staff: { id: string; label: string }[];
  admin?: boolean;
  onTaken?: (assigneeId?: string, label?: string) => void;
}) {
  const router = useSafeRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "claimed" | "assigned" | "changed" | "failed">("idle");
  const claimable = canClaimDeskWork(kind, status);
  const mine = Boolean(meId && assignedTo && assignedTo === meId);

  async function submit(formData: FormData) {
    setPhase("saving");
    try {
      const result = await assignDeskWork(formData);
      setPhase(result);
      if (result === "claimed") onTaken?.(meId ?? undefined, "You");
      if (result === "assigned") {
        const assigneeId = String(formData.get("assignee") ?? "");
        const label = staff.find((person) => person.id === assigneeId)?.label;
        onTaken?.(assigneeId, label);
        router?.refresh();
      }
      if (result === "changed") router?.refresh();
    } catch {
      setPhase("failed");
    }
  }

  if (admin && claimable && staff.length) {
    return (
      <form className="desk-assign-bar" action={submit}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <label className="desk-ticket-note-label">
          Assign to
          <select
            name="assignee"
            className={inputClass}
            defaultValue={assignedTo ?? ""}
            aria-label="Assign to"
            disabled={phase === "saving"}
          >
            <option value="" disabled>
              Choose staff
            </option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={btnPrimary} disabled={phase === "saving"}>
          {phase === "saving" ? "Saving…" : assignedTo ? "Reassign" : "Assign"}
        </button>
        {phase === "assigned" ? <p className="desk-save-state" role="status">Assigned.</p> : null}
        {phase === "changed" || phase === "failed" ? (
          <p className="desk-save-state" role="status">
            {phase === "changed" ? "This item is closed or no longer available." : "Could not assign. Try again."}
          </p>
        ) : null}
      </form>
    );
  }

  if (mine) return <span className="desk-pill is-done">You have this</span>;
  if (!claimable) {
    return <span className="desk-pill is-hold">Unassigned</span>;
  }
  return (
    <form className="desk-assign-bar" action={submit}>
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
