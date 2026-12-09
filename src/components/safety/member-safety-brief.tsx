"use client";

import { useEffect, useState } from "react";
import {
  MEMBER_SAFETY_BRIEF,
  MEMBER_SAFETY_BRIEF_KEY,
  MEMBER_SAFETY_BRIEF_SESSION_KEY,
  markSafetyBriefDismissed,
  markSafetyBriefShown,
  readSafetyBriefMemory,
  safetyBriefSessionStamp,
  safetyBriefShownThisSession,
  shouldShowSafetyBrief,
  writeSafetyBriefMemory,
  type SafetyBriefMemory,
} from "@/lib/safety/member-brief";

/** Serialize concurrent mounts (Strict Mode / multi-profile Home refresh). */
let briefGate: Promise<void> = Promise.resolve();

function readMemory(): SafetyBriefMemory {
  try {
    return readSafetyBriefMemory(localStorage.getItem(MEMBER_SAFETY_BRIEF_KEY));
  } catch {
    return {};
  }
}

function saveMemory(memory: SafetyBriefMemory) {
  try {
    localStorage.setItem(MEMBER_SAFETY_BRIEF_KEY, writeSafetyBriefMemory(memory));
  } catch {
    /* private mode */
  }
}

function readSessionStamp(): string | null {
  try {
    return sessionStorage.getItem(MEMBER_SAFETY_BRIEF_SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionStamp(lastSignInAt: string | null) {
  try {
    sessionStorage.setItem(MEMBER_SAFETY_BRIEF_SESSION_KEY, safetyBriefSessionStamp(lastSignInAt));
  } catch {
    /* private mode */
  }
}

export function MemberSafetyBrief() {
  const [open, setOpen] = useState(false);
  const [signInAt, setSignInAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const previous = briefGate;
    let release!: () => void;
    briefGate = new Promise<void>((resolve) => {
      release = resolve;
    });

    void (async () => {
      await previous;
      try {
        let lastSignInAt: string | null = null;
        try {
          const { createClient } = await import("@/lib/supabase/client");
          const { data } = await createClient().auth.getSession();
          lastSignInAt = data.session?.user?.last_sign_in_at ?? null;
        } catch {
          /* still decide from local memory */
        }
        if (!active) return;
        setSignInAt(lastSignInAt);
        const now = Date.now();
        const memory = readMemory();
        // Account-level only — not per profile. One show per tab sign-in session.
        if (safetyBriefShownThisSession(readSessionStamp(), lastSignInAt)) return;
        if (!shouldShowSafetyBrief(memory, now, { lastSignInAt })) return;
        saveMemory(markSafetyBriefShown(memory, now, lastSignInAt));
        writeSessionStamp(lastSignInAt);
        if (active) setOpen(true);
      } finally {
        release();
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  function acknowledge() {
    setOpen(false);
    saveMemory(markSafetyBriefDismissed(readMemory(), Date.now(), signInAt));
    writeSessionStamp(signInAt);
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
        <button
          type="button"
          className="safety-brief-dismiss is-blink"
          onClick={acknowledge}
          aria-label="Got it"
        >
          Got it
        </button>
      </footer>
    </section>
  );
}
