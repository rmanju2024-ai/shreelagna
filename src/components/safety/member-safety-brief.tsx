"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MEMBER_SAFETY_BRIEF, MEMBER_SAFETY_BRIEF_KEY } from "@/lib/safety/member-brief";

export function MemberSafetyBrief() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(MEMBER_SAFETY_BRIEF_KEY) === "1") return;
    } catch {
      /* private mode — still show once this session */
    }
    setOpen(true);
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(MEMBER_SAFETY_BRIEF_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  if (!open) return null;

  const copy = MEMBER_SAFETY_BRIEF;
  return (
    <section className="safety-brief" aria-label="Safety do’s and don’ts" role="region">
      <header className="safety-brief-head">
        <div>
          <p className="safety-brief-kicker">{copy.kicker}</p>
          <h2>{copy.title}</h2>
          <p className="safety-brief-lead">{copy.lead}</p>
        </div>
        <button type="button" className="safety-brief-dismiss" onClick={dismiss} aria-label="Dismiss safety tips">
          Got it
        </button>
      </header>
      <div className="safety-brief-grid">
        <div>
          <h3>Do</h3>
          <ul>
            {copy.dos.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Don’t</h3>
          <ul>
            {copy.donts.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="safety-brief-more">
        <Link href={copy.moreHref} onClick={dismiss}>
          {copy.moreLabel}
        </Link>
        {" · "}
        <button type="button" className="safety-brief-linkish" onClick={dismiss}>
          Dismiss
        </button>
      </p>
    </section>
  );
}
