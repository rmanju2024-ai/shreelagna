"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { btnPrimary } from "@/lib/ui/classes";
import { sendRenewAlerts } from "./actions";
import type { RenewalFilter, RenewalLine, RenewalOutcome } from "./renewals";

const isRecorded = (outcome: RenewalOutcome | undefined) => outcome === "sent" || outcome === "already_sent";

export function RenewalList({ show, lines, initialRequestId }: {
  show: RenewalFilter;
  lines: RenewalLine[];
  initialRequestId: string;
}) {
  const [outcomes, setOutcomes] = useState<Partial<Record<string, RenewalOutcome>>>({});
  const [pending, setPending] = useState<{ ids: string[]; bulk: boolean } | null>(null);
  const [error, setError] = useState("");
  const requestId = useRef(initialRequestId);
  const inFlight = useRef(false);

  const ids = lines.map((row) => row.profileId);
  const remaining = ids.filter((id) => !isRecorded(outcomes[id]) && outcomes[id] !== "not_eligible");
  const recorded = ids.filter((id) => isRecorded(outcomes[id])).length;
  const skipped = ids.filter((id) => outcomes[id] === "not_eligible").length;
  const unknown = ids.filter((id) => outcomes[id] === "unconfirmed").length;
  const summary = recorded + skipped + unknown > 0
    ? [
      `${recorded} of ${ids.length} recorded on this page.`,
      skipped ? `${skipped} no longer eligible for this filter.` : "",
      unknown ? `${unknown} unconfirmed; safe to retry here.` : "",
    ].filter(Boolean).join(" ")
    : "";

  async function send(targets: string[], bulk: boolean) {
    if (inFlight.current || !targets.length) return;
    inFlight.current = true;
    setPending({ ids: targets, bulk });
    setError("");
    const next: Partial<Record<string, RenewalOutcome>> = Object.fromEntries(targets.map((id) => [id, "unconfirmed"]));
    try {
      const result = await sendRenewAlerts({ show, profileIds: targets, requestId: requestId.current });
      if (result.ok) {
        for (const { profileId, outcome } of result.outcomes) next[profileId] = outcome;
      } else {
        setError(result.error);
      }
    } catch {
      setError("Could not confirm these reminders.");
    } finally {
      setOutcomes((previous) => ({ ...previous, ...next }));
      setPending(null);
      inFlight.current = false;
    }
  }

  return (
    <>
      <div className="desk-id-search">
        <button
          type="button"
          className={`${btnPrimary} btn-3d-sm`}
          disabled={pending !== null || !remaining.length}
          aria-busy={pending?.bulk}
          onClick={() => void send(remaining, true)}
        >
          {pending?.bulk ? "Sending…" : remaining.length ? `Send alerts on this page (${remaining.length})` : "No alerts left on this page"}
        </button>
      </div>
      <p className="desk-empty">Reminders appear in the selected profile’s Alerts, separate from the Home review note.</p>
      <div role="status">{pending ? "Recording renewal alerts…" : [summary, error].filter(Boolean).join(" ")}</div>
      <ul className="desk-renew-list">
        {lines.map(({ profileId, title, code, detail }) => {
          const outcome = outcomes[profileId];
          const sending = pending?.ids.includes(profileId);
          const done = isRecorded(outcome) || outcome === "not_eligible";
          return (
            <li key={profileId} className="desk-renew-row">
              <Link href={`/desk/people?open=${profileId}`} className="desk-renew-who">
                <strong>{title}</strong>
                {code ? <span>{code}</span> : null}
              </Link>
              <p>{detail}</p>
              <button
                type="button"
                className={`${btnPrimary} btn-3d-sm desk-renew-send`}
                disabled={pending !== null || done}
                aria-busy={sending}
                onClick={() => void send([profileId], false)}
              >
                {sending ? "Sending…" : isRecorded(outcome) ? "Recorded" : outcome === "not_eligible" ? "Not eligible" : outcome === "unconfirmed" ? "Retry alert" : "Send alert"}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
