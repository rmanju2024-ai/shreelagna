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
        <p className="safety-brief-kicker">{copy.kicker}</p>
        <h2>{copy.title}</h2>
        <p className="safety-brief-lead">{copy.lead}</p>
      </header>

      <div className="safety-brief-grid">
        <div className="safety-brief-col is-do">
          <h3>Do</h3>
          <ul>
            {copy.dos.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div className="safety-brief-col is-dont">
          <h3>Don’t</h3>
          <ul>
            {copy.donts.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>

      <footer className="safety-brief-actions">
        <button type="button" className="safety-brief-dismiss" onClick={dismiss} aria-label="Dismiss safety tips">
          Got it
        </button>
        <Link href={copy.moreHref} className="safety-brief-more-link" onClick={dismiss}>
          {copy.moreLabel}
        </Link>
      </footer>
    </section>
  );
}
