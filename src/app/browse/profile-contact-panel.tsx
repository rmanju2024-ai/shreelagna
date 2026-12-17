"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { revealContact } from "@/app/app/profiles/actions";
import type { ProfileData } from "@/app/browse/profile-redesign";
import { emitQuotaSoft } from "@/components/quota-soft-toast";
import { PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { buildQuotaSoftNotice } from "@/lib/membership/quota-notice";
import { DAILY_LIMIT_MESSAGE, DAILY_NEW_FAMILY_CAP } from "@/lib/membership/quota";

export function ContactPanel({
  profileId,
  contact,
}: {
  profileId: string;
  contact: NonNullable<ProfileData["contact"]>;
}) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [shown, setShown] = useState<{ mobile: string; email: string } | null>(null);
  const [quota, setQuota] = useState({ used: contact.used, left: contact.left, limit: contact.limit });

  function onConfirm() {
    setAsk(false);
    setBusy(true);
    setFail(null);
    setShown(null);
    void revealContact(profileId).then((res) => {
      setBusy(false);
      if (!res.ok) {
        setShown(null);
        setAsk(true);
        setFail(
          res.error === "mobile"
            ? "Verify your mobile before contact can be shown."
            : res.error === "incomplete"
            ? "Fill every required detail on your biodata first."
            : res.error === "daily"
              ? DAILY_LIMIT_MESSAGE
              : res.error === "quota"
                ? "This plan’s profile limit is used. Request Five more on Plans."
                : res.error === "review"
                  ? "Contact opens when live."
                : res.error === "contact_private"
                  ? "This member keeps contact private."
                : res.error === "need_interest"
                  ? "Send interest first. Then contact can be shown."
                : res.error === "need_accept"
                  ? "Contact opens after they accept your interest."
                : "Could not show contact just now. Try again.",
        );
        return;
      }
      setShown({ mobile: res.mobile || "Not on file", email: res.email || "Not on file" });
      if (res.limit != null) setQuota({ used: res.used ?? quota.used, left: res.left ?? quota.left, limit: res.limit });
      emitQuotaSoft(
        buildQuotaSoftNotice(
          { kind: "welcome", live: true, daysLeft: 0 },
          {
            limit: res.limit ?? quota.limit,
            used: res.used ?? quota.used,
            left: res.left ?? quota.left,
            canSend: (res.left ?? 1) > 0,
            touchedIds: [],
            dailyLimit: DAILY_NEW_FAMILY_CAP,
            dailyUsed: 0,
            dailyLeft: res.dailyLeft ?? null,
          },
          res.error === "daily" || res.error === "quota" ? res.error : "send",
        ),
      );
    }).catch(() => {
      setBusy(false);
      setShown(null);
      setAsk(true);
      setFail("Could not show contact just now. Try again.");
    });
  }

  return (
    <section className="pv-contact">
      <p className="pv-contact-title">
        <span className="pv-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 4h4l2 4-2 1a12 12 0 0 0 5 5l1-2 4 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
          </svg>
        </span>
        {contact.self ? "Your mobile & email" : "Mobile & email"}
      </p>
      {contact.self || contact.locked || contact.needComplete || contact.needPlan || shown ? null : (
        <p className="pv-contact-quota">
          {contact.counted
            ? "Tap to view."
            : "Viewing contact uses 1 contact view from your plan."}
        </p>
      )}
      {shown ? (
        <>
          <ul>
            <li>
              <span>Mobile</span>
              <strong>{shown.mobile || "Not on file"}</strong>
            </li>
            <li>
              <span>Email</span>
              <strong>{shown.email || "Not on file"}</strong>
            </li>
          </ul>
        </>
      ) : contact.locked ? (
        <p className="pv-contact-note">Mobile and email are kept private on this profile.</p>
      ) : contact.needComplete && contact.needPlan ? (
        <ul>
          <li><span>Mobile</span><HeldMark tip="Finish your profile and get a plan to see contact." /></li>
          <li><span>Email</span><HeldMark tip="Finish your profile and get a plan to see contact." /></li>
        </ul>
      ) : contact.needComplete ? (
        <p className="pv-contact-note">
          {PROFILE_FINISH_LINE} <Link href="/app/account">Finish now</Link>
        </p>
      ) : contact.needPlan ? (
        <ul>
          <li><span>Mobile</span><HeldMark tip="Get a plan to see contact." /></li>
          <li><span>Email</span><HeldMark tip="Get a plan to see contact." /></li>
        </ul>
      ) : contact.needInterest ? (
        <p className="pv-contact-note">
          {contact.received
            ? "They sent you interest. Accept to see their contact."
            : "Send interest first to see contact."}
        </p>
      ) : contact.needAccept ? (
        <p className="pv-contact-note">Contact opens after they accept your interest.</p>
      ) : contact.awaitingReview ? (
        <p className="pv-contact-note">Being checked. Contact opens after approval.</p>
      ) : busy ? (
        <p className="pv-contact-note">Opening contact…</p>
      ) : contact.canReveal ? (
        ask ? (
          <div className="pv-contact-ask">
            {fail ? <p className="pv-contact-note">{fail}</p> : null}
            <button type="button" onClick={onConfirm} disabled={busy}>
              View contact
            </button>
            <button type="button" onClick={() => setAsk(false)}>
              Not now
            </button>
          </div>
        ) : (
          <button type="button" className="pv-contact-open" onClick={() => setAsk(true)}>
            View contact
          </button>
        )
      ) : (
        <p className="pv-contact-note">
          No contact views left. <Link href="/app/plans">See plans</Link>
        </p>
      )}
    </section>
  );
}

/** One withheld mark + one tip — never mix “Hidden” and “Locked” reasons on the same profile. */

export function HeldMark({ tip }: { tip: string }) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (btnRef.current?.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sheet =
    open && host && tip ? (
      <div
        className="pv-held-layer"
        role="presentation"
        onClick={() => setOpen(false)}
      >
        <div
          ref={cardRef}
          className="pv-held-card"
          role="dialog"
          aria-modal="true"
          aria-label="Why this is hidden"
          onClick={(event) => event.stopPropagation()}
        >
          <p className="pv-held-card-kicker">Hidden</p>
          <p className="pv-held-card-copy">{tip}</p>
          <button type="button" className="pv-held-card-ok" onClick={() => setOpen(false)}>
            OK
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`pv-lock-chip${open ? " is-open" : ""}`}
        aria-label={`Hidden. ${tip}`}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        Hidden
      </button>
      {sheet && host ? createPortal(sheet, host) : null}
    </>
  );
}
