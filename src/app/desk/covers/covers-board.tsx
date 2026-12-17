"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { createPortal } from "react-dom";
import { useActionState, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GrantPlanForm } from "@/app/desk/plans/plan-action-forms";
import { grantPlan, updatePlanMembership, type PlanActionState } from "@/app/desk/plans/actions";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { formatInr } from "@/lib/membership/catalog";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";

export type CoverRow = {
  id: string;
  user_id: string;
  profile_id: string | null;
  member_code: string | null;
  email: string;
  display_name: string;
  plan_code: string;
  plan_name: string;
  plan_price: string;
  source: string;
  status: string;
  cover_state: string;
  created_at: string;
  ends_at: string | null;
  note: string | null;
  replaces_live: boolean;
};

type GrantOption = { code: string; name: string; months: number; priceInr: number };
type Panel = "menu" | "approve" | "reject" | "extend" | "exchange" | "refund" | "note";

function coverLabel(state: string) {
  if (state === "pending") return "Waiting";
  if (state === "active") return "Live";
  if (state === "expired") return "Expired";
  if (state === "declined" || state === "cancelled") return "Closed";
  return state.replace(/_/g, " ");
}

function sourceLabel(source: string) {
  if (source === "grant") return "Granted by staff";
  if (source === "request") return "Member request";
  return source.replace(/_/g, " ");
}

function ActionFields({ id, operation }: { id: string; operation: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="operation" value={operation} />
    </>
  );
}

function CoverDialog({
  row,
  catalog,
  admin,
  onClose,
}: {
  row: CoverRow;
  catalog: GrantOption[];
  admin: boolean;
  onClose: () => void;
}) {
  const dialogRef = useTicketDialog(row.id, onClose);
  const [panel, setPanel] = useState<Panel>("menu");
  const [state, action, pending] = useActionState(updatePlanMembership, null as PlanActionState | null);
  const [grantState, grantAction, grantPending] = useActionState(grantPlan, null);
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState(row.note ?? "");
  const [refund, setRefund] = useState("");
  const [exchangePlan, setExchangePlan] = useState(
    catalog.find((item) => item.code !== row.plan_code && item.code !== "plus5")?.code
      ?? catalog.find((item) => item.code !== row.plan_code)?.code
      ?? catalog[0]?.code
      ?? "",
  );
  const [firstGrantId] = useState(() => crypto.randomUUID());
  const [flash, setFlash] = useState<string | null>(null);
  const grantRequestId = grantState?.requestId ?? firstGrantId;
  const busy = pending || grantPending;
  const canMoney = row.status === "active";
  const canDecide = row.status === "pending";
  const canExchange = admin && Boolean(row.member_code) && canMoney;

  const [seenAction, setSeenAction] = useState({ pending, state });
  if (seenAction.pending !== pending || seenAction.state !== state) {
    setSeenAction({ pending, state });
    if (pending) {
      setFlash("Updating membership…");
    } else if (state) {
      setFlash(state.ok ? state.message : state.error);
      if (state.ok) setPanel("menu");
    }
  }

  const [seenGrant, setSeenGrant] = useState({ grantPending, grantState });
  if (seenGrant.grantPending !== grantPending || seenGrant.grantState !== grantState) {
    setSeenGrant({ grantPending, grantState });
    if (grantPending) {
      setFlash("Updating membership…");
    } else if (grantState) {
      setFlash(grantState.ok ? grantState.message : grantState.error);
      if (grantState.ok) setPanel("menu");
    }
  }

  return createPortal(
    <div className="desk-ticket-layer" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="desk-ticket-modal card-3d covers-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="covers-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="desk-ticket-modal-head">
          <div>
            <p className="browse-kicker">{coverLabel(row.cover_state)}</p>
            <h2 id="covers-dialog-title">{row.display_name}</h2>
            <p className="desk-ticket-meta">
              {row.plan_name} · {sourceLabel(row.source)} · {formatIstDateTime(row.created_at)}
            </p>
          </div>
          <div className="help-request-head-actions">
            <span className={`desk-pill ${row.cover_state === "active" ? "is-done" : row.cover_state === "expired" ? "is-hold" : row.cover_state === "pending" ? "is-open" : ""}`}>
              {coverLabel(row.cover_state)}
            </span>
            <button type="button" className="help-request-x" aria-label="Close" data-dialog-close onClick={onClose}>
              ×
            </button>
          </div>
        </header>

        <div className="desk-ticket-modal-grid covers-modal-grid">
          <article className={`${cardClass} card-3d desk-case`}>
            <dl className="desk-ticket-facts">
              <div>
                <dt>Google account</dt>
                <dd>{row.email || "—"}</dd>
              </div>
              <div>
                <dt>Profile ID</dt>
                <dd>{row.member_code ?? (row.profile_id ? "—" : "Account-level (legacy)")}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{row.plan_name}{row.plan_price ? ` · ${row.plan_price}` : ""}</dd>
              </div>
              {row.ends_at ? (
                <div>
                  <dt>Until</dt>
                  <dd>{formatIstDateTime(row.ends_at)}</dd>
                </div>
              ) : null}
              {row.note ? (
                <div className="desk-ticket-field-wide">
                  <dt>Invoice / note</dt>
                  <dd>{row.note}</dd>
                </div>
              ) : null}
            </dl>
            {row.replaces_live ? (
              <p className="desk-profile-nudge">
                Approve replaces the live cover {row.profile_id ? "for this profile" : "across this account"}.
              </p>
            ) : null}
          </article>

          <article className={`${cardClass} card-3d desk-case covers-ops`} aria-busy={busy}>
            {panel === "menu" ? (
              <>
                <h3 className="covers-ops-title">Choose an action</h3>
                <div className="covers-ops-grid">
                  {canDecide ? (
                    <>
                      <button type="button" className={btnPrimary} onClick={() => setPanel("approve")}>Approve</button>
                      <button type="button" className={btnGhost} onClick={() => setPanel("reject")}>Reject</button>
                    </>
                  ) : null}
                  {canMoney ? (
                    <>
                      <button type="button" className={btnPrimary} onClick={() => setPanel("extend")}>Extend</button>
                      {canExchange ? (
                        <button type="button" className={btnGhost} onClick={() => setPanel("exchange")}>Exchange</button>
                      ) : null}
                      <button type="button" className={btnGhost} onClick={() => setPanel("refund")}>Refund</button>
                      <button type="button" className={btnGhost} onClick={() => setPanel("note")}>Save note</button>
                    </>
                  ) : null}
                  {!canDecide && !canMoney ? (
                    <p className="desk-empty">No further actions on this closed cover.</p>
                  ) : null}
                </div>
              </>
            ) : null}

            {panel === "approve" ? (
              <form action={action} className="covers-ops-form">
                <ActionFields id={row.id} operation="confirm" />
                <input type="hidden" name="plan" value={row.plan_code} />
                <input type="hidden" name="profile" value={row.profile_id ?? ""} />
                <h3 className="covers-ops-title">Approve request</h3>
                <p>Mark UPI as received and activate {row.plan_name}.</p>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Approving…" : "Approve"}</button>
                </div>
              </form>
            ) : null}

            {panel === "reject" ? (
              <form action={action} className="covers-ops-form">
                <ActionFields id={row.id} operation="decline" />
                <input type="hidden" name="plan" value={row.plan_code} />
                <input type="hidden" name="profile" value={row.profile_id ?? ""} />
                <h3 className="covers-ops-title">Reject request</h3>
                <p>Close this waiting request without activating a cover.</p>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnGhost} disabled={busy}>{busy ? "Rejecting…" : "Reject"}</button>
                </div>
              </form>
            ) : null}

            {panel === "extend" ? (
              <form action={action} className="covers-ops-form">
                <ActionFields id={row.id} operation="extend" />
                <h3 className="covers-ops-title">Extend cover</h3>
                <p>{row.cover_state === "expired" ? "Restore access by adding months from now." : "Add months onto the current end date."}</p>
                <label className="desk-ticket-note-label">
                  Extra months
                  <input name="months" type="number" min={1} max={24} required className={inputClass}
                    value={months} onChange={(event) => setMonths(event.target.value)} />
                </label>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Extending…" : "Extend"}</button>
                </div>
              </form>
            ) : null}

            {panel === "exchange" && row.member_code ? (
              <form action={grantAction} className="covers-ops-form">
                <input type="hidden" name="request_id" value={grantRequestId} />
                <input type="hidden" name="member" value={row.member_code} />
                <h3 className="covers-ops-title">Exchange plan</h3>
                <p>Replace the live cover with another catalog plan for {row.member_code}.</p>
                <label className="desk-ticket-note-label">
                  New plan
                  <select name="plan" required className={inputClass} value={exchangePlan}
                    onChange={(event) => setExchangePlan(event.target.value)}>
                    {catalog.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.name} · {item.months} mo · {formatInr(item.priceInr)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Exchanging…" : "Exchange"}</button>
                </div>
              </form>
            ) : null}

            {panel === "refund" ? (
              <form action={action} className="covers-ops-form">
                <ActionFields id={row.id} operation="refund" />
                <h3 className="covers-ops-title">Refund / cancel</h3>
                <p>Cancel the cover and note the refund. No payment is sent from Desk.</p>
                <label className="desk-ticket-note-label">
                  Refund reason
                  <input name="note" className={inputClass} maxLength={500} value={refund}
                    onChange={(event) => setRefund(event.target.value)} placeholder="UPI refund / reason" />
                </label>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnGhost} disabled={busy}>{busy ? "Saving…" : "Refund"}</button>
                </div>
              </form>
            ) : null}

            {panel === "note" ? (
              <form action={action} className="covers-ops-form">
                <ActionFields id={row.id} operation="invoice_note" />
                <h3 className="covers-ops-title">Save note</h3>
                <p>Keep the UPI reference or invoice details on this cover.</p>
                <label className="desk-ticket-note-label">
                  Invoice / note
                  <textarea name="note" required rows={3} className={inputClass} maxLength={500}
                    value={note} onChange={(event) => setNote(event.target.value)} />
                </label>
                <div className="covers-ops-actions">
                  <button type="button" className={btnGhost} onClick={() => setPanel("menu")} disabled={busy}>Back</button>
                  <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Saving…" : "Save note"}</button>
                </div>
              </form>
            ) : null}

            <div role="status" aria-live="polite">
              {flash ? <p className="desk-profile-nudge">{flash}</p> : null}
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function CoversBoard({
  rows,
  catalog,
  admin,
  grantRequestId,
  listFailed,
}: {
  rows: CoverRow[];
  catalog: GrantOption[];
  admin: boolean;
  grantRequestId: string;
  listFailed: boolean;
}) {
  const router = useRouter();
  const path = usePathname() ?? "/desk/covers";
  const params = useSearchParams();
  const mounted = useMounted();
  const [, startOpening] = useTransition();
  const openId = params.get("open");
  const openRow = rows.find((row) => row.id === openId) ?? null;


  function go(href: string) {
    try {
      router.replace(href, { scroll: false });
    } catch {
      if (typeof window !== "undefined") window.location.assign(href);
    }
  }

  function close() {
    const q = new URLSearchParams(params.toString());
    q.delete("open");
    const next = q.toString();
    go(next ? `${path}?${next}` : path);
  }

  function open(id: string) {
    const q = new URLSearchParams(params.toString());
    q.set("open", id);
    startOpening(() => go(`${path}?${q.toString()}`));
  }

  return (
    <>
      {admin ? (
        <div className="covers-grant">
          <h3 className="desk-section-title">Grant a plan</h3>
          <p className="browse-saved-note">Admin only. Do not grant to an admin account.</p>
          <GrantPlanForm catalog={catalog} initialRequestId={grantRequestId} />
        </div>
      ) : (
        <p className="browse-saved-note">Only an admin can grant a plan by profile ID. Staff can open a cover to Approve, Reject, Extend, Refund, or Save note.</p>
      )}

      <ul className="desk-staff-list">
        {listFailed ? (
          <li className="desk-empty">Could not load memberships. Reload to try again.</li>
        ) : rows.length ? (
          rows.map((row) => (
            <li key={row.id} className={`${cardClass} desk-client-card`}>
              <header className="desk-client-head">
                <div>
                  <p className="desk-client-kicker">{coverLabel(row.cover_state)}</p>
                  <h3>{row.display_name}</h3>
                </div>
                <span className={`desk-pill ${row.cover_state === "active" ? "is-done" : row.cover_state === "expired" ? "is-hold" : row.cover_state === "pending" ? "is-open" : ""}`}>
                  {coverLabel(row.cover_state)}
                </span>
              </header>
              <dl className="desk-client-facts">
                <div>
                  <dt>Plan</dt>
                  <dd>{row.plan_name}{row.plan_price ? ` · ${row.plan_price}` : ""}</dd>
                </div>
                <div>
                  <dt>Profile ID</dt>
                  <dd>{row.member_code ?? "—"}</dd>
                </div>
                <div>
                  <dt>Asked</dt>
                  <dd>{formatIstDateTime(row.created_at)}</dd>
                </div>
              </dl>
              {row.replaces_live ? (
                <p className="desk-profile-nudge">Approve would replace a live cover.</p>
              ) : null}
              <button type="button" className={btnPrimary} onClick={() => open(row.id)}>
                Open actions
              </button>
            </li>
          ))
        ) : (
          <li className="desk-empty">No covers in this list. Welcome gifts do not appear here.</li>
        )}
      </ul>

      {mounted && openRow ? (
        <CoverDialog row={openRow} catalog={catalog} admin={admin} onClose={close} />
      ) : null}
    </>
  );
}
