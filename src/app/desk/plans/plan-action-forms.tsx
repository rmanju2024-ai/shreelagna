"use client";

import { useActionState, useState } from "react";
import { grantPlan, updatePlanMembership } from "@/app/desk/plans/actions";
import { formatInr } from "@/lib/membership/catalog";
import { btnGhost, btnPrimary, inputClass } from "@/lib/ui/classes";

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

type PlanActionRow = {
  id: string;
  status: string;
  plan_code: string;
  profile_id: string | null;
  note?: string | null;
};

function ActionFields({ id, operation }: { id: string; operation: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="operation" value={operation} />
    </>
  );
}

export function PlanRowActions({ row }: { row: PlanActionRow }) {
  const [state, action, pending] = useActionState(updatePlanMembership, null);
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState<string>();
  const [refund, setRefund] = useState("");
  return (
    <>
      {row.status === "pending" ? (
        <div className="plans-desk-actions" aria-busy={pending}>
          {(["confirm", "decline"] as const).map((operation) => (
            <form key={operation} action={action}>
              <ActionFields id={row.id} operation={operation} />
              <input type="hidden" name="plan" value={row.plan_code} />
              <input type="hidden" name="profile" value={row.profile_id ?? ""} />
              <button type="submit" className={operation === "confirm" ? btnPrimary : btnGhost} disabled={pending}>
                {operation === "confirm" ? "Confirm" : "Decline"}
              </button>
            </form>
          ))}
        </div>
      ) : null}
      {row.status === "active" ? (
        <div className="plans-desk-money" aria-busy={pending}>
          <form action={action} className="desk-assign-bar">
            <ActionFields id={row.id} operation="extend" />
            <label className="desk-ticket-note-label">
              Extra months
              <input name="months" type="number" min={1} max={24} required className={inputClass}
                value={months} onChange={(event) => setMonths(event.target.value)} />
            </label>
            <button type="submit" className={btnGhost} disabled={pending}>Extend</button>
          </form>
          <form action={action} className="desk-assign-bar">
            <ActionFields id={row.id} operation="invoice_note" />
            <input name="note" className={inputClass} placeholder="UPI ref / invoice note" aria-label="UPI ref / invoice note"
              maxLength={500} required value={note ?? row.note ?? ""} onChange={(event) => setNote(event.target.value)} />
            <button type="submit" className={btnGhost} disabled={pending}>Save note</button>
          </form>
          <form action={action} className="desk-assign-bar">
            <ActionFields id={row.id} operation="refund" />
            <input name="note" className={inputClass} placeholder="Refund reason" aria-label="Refund reason"
              maxLength={500} value={refund} onChange={(event) => setRefund(event.target.value)} />
            <button type="submit" className={btnGhost} disabled={pending}>Refund / cancel</button>
          </form>
        </div>
      ) : null}
      {row.status === "pending" || row.status === "active" || pending || state ? (
        <div role="status" aria-live="polite">
          {pending || state ? (
            <p className="desk-profile-nudge">{pending ? "Updating membership…" : state?.ok ? state.message : state?.error}</p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
