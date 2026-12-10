"use client";

import { useActionState, useState } from "react";
import { grantPlan } from "@/app/desk/plans/actions";
import { formatInr } from "@/lib/membership/catalog";
import { btnPrimary, inputClass } from "@/lib/ui/classes";

type GrantOption = { code: string; name: string; months: number; priceInr: number };

function GrantFields({ catalog }: { catalog: GrantOption[] }) {
  const [member, setMember] = useState("");
  const [plan, setPlan] = useState(catalog.find(({ code }) => code === "gold")?.code ?? catalog[0]?.code ?? "");
  return (
    <>
      <label className="desk-ticket-note-label">
        Profile ID
        <input name="member" required className={inputClass} placeholder="MC-IN-F-44093842" autoComplete="off"
          value={member} onChange={(event) => setMember(event.target.value)} />
      </label>
      <label className="desk-ticket-note-label">
        Plan
        <select name="plan" required className={inputClass} value={plan} onChange={(event) => setPlan(event.target.value)}>
          {catalog.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name} · {item.months} mo · {formatInr(item.priceInr)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function GrantPlanForm({ catalog, initialRequestId }: { catalog: GrantOption[]; initialRequestId: string }) {
  // Keep the key stable through unrelated page refreshes and failed/uncertain responses.
  const [firstRequestId] = useState(initialRequestId);
  const [state, action, pending] = useActionState(grantPlan, null);
  const requestId = state?.requestId ?? firstRequestId;
  return (
    <div>
      <form action={action} className="desk-ticket-note-form plans-grant" aria-busy={pending}>
        <input type="hidden" name="request_id" value={requestId} />
        <GrantFields key={requestId} catalog={catalog} />
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Granting…" : "Grant plan"}
        </button>
      </form>
      <div role="status" aria-live="polite">
        {pending || state ? (
          <p className="desk-profile-nudge">{pending ? "Granting plan…" : state?.ok ? state.message : state?.error}</p>
        ) : null}
      </div>
    </div>
  );
}
