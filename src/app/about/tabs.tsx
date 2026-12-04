"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GoogleSignIn } from "@/app/login/google-button";
import { SupportRequests } from "@/app/about/support-requests";
import { ContactForm } from "@/app/contact/contact-form";
import type { MemberSupportRequest } from "@/lib/desk/tickets";
import { cardClass } from "@/lib/ui/classes";

type Tab = "about" | "help" | "requests" | "faq";

const TABS: { id: Tab; full: string; short: string }[] = [
  { id: "about", full: "About us", short: "About" },
  { id: "help", full: "Help & contact", short: "Help" },
  { id: "faq", full: "FAQs", short: "FAQs" },
  { id: "requests", full: "Your requests", short: "Requests" },
];

function parseTab(raw: string | null): Tab {
  if (raw === "help" || raw === "requests" || raw === "faq") return raw;
  return "about";
}

/* ── Tab bar ─────────────────────────────────────────────── */
function TabBar({
  active,
  onChange,
  requestCount,
}: {
  active: Tab;
  onChange(t: Tab): void;
  requestCount: number;
}) {
  return (
    <div className="about-tabs-bar" role="tablist">
      {TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className="about-tab-btn"
        >
          <span className="about-tab-full">{t.full}</span>
          <span className="about-tab-short">{t.short}</span>
          {t.id === "requests" && requestCount > 0 ? (
            <b className="about-tab-count">{requestCount}</b>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/* ── About content ───────────────────────────────────────── */
function AboutContent({ user }: { user: boolean }) {
  return (
    <div className="about-tab-panel" role="tabpanel" aria-label="About us">
      <div className="public-card-grid">
        {[
          ["Who we serve",   "Indian families, with care and respect."],
          ["How you begin",  "A Gmail sign-in. Family may write for the bride or groom. Conversation starts when both families are ready."],
          ["How we keep faith", "For adults only. Private details stay private. Community, if shared, is treated with care."],
        ].map(([t, d]) => (
          <article key={t} className={`${cardClass} public-story-card`}>
            <h2 className="font-[family-name:var(--font-display)]">{t}</h2>
            <p>{d}</p>
          </article>
        ))}
      </div>

      {user ? null : (
        <div className="public-cta">
          <GoogleSignIn label="Continue with Gmail" tone="ivory" />
        </div>
      )}
    </div>
  );
}

/* ── Help content ────────────────────────────────────────── */
function RequestsContent({
  user,
  requests,
  desk,
  meId,
  status,
}: {
  user: boolean;
  requests: MemberSupportRequest[];
  desk: boolean;
  meId: string | null;
  status: string;
}) {
  return (
    <div className="about-tab-panel" role="tabpanel" aria-label="Your requests">
      {user ? (
        <SupportRequests requests={requests} desk={desk} meId={meId} status={status} />
      ) : (
        <section className="help-requests">
          <h2>Your requests</h2>
          <p>Sign in to see notes you sent to staff, and how each one is going.</p>
          <div className="public-cta">
            <GoogleSignIn label="Continue with Gmail" tone="ivory" />
          </div>
        </section>
      )}
    </div>
  );
}

const FAQS: { q: string; a: string }[] = [
  {
    q: "What is Marriage Connect?",
    a: "Marriage Connect.in is a matrimony house for Indian families. Love begins here. You look for a bride or a groom, write a profile, and talk when both families are ready.",
  },
  {
    q: "Who is this for?",
    a: "Adults in Indian families. The bride, the groom, or a parent can sign in and write the profile.",
  },
  {
    q: "Why create a profile here?",
    a: "The profile is how another family sees you. Without it there is nothing to discover, shortlist, or write to. One clear profile is enough to begin.",
  },
  {
    q: "Why is Gmail the way in?",
    a: "Gmail is the key to the account. A family already has one, so there is no new password to remember. Profiles, chats, and the plan stay on that Gmail.",
  },
  {
    q: "What is WhatsApp for?",
    a: "WhatsApp is not the login. After Gmail, a code on WhatsApp confirms the mobile on the profile. You share that number with another family only when you choose.",
  },
  {
    q: "I do not have WhatsApp. What do I do?",
    a: "Sign in with Gmail and write the profile anyway. Confirming the mobile waits until that number has WhatsApp. If you are stuck, write to us from Help.",
  },
  {
    q: "How do I add another profile?",
    a: "On Home, choose Add another. One Gmail can hold up to three profiles. Switch marks which one is in use. Discover and chat follow that profile.",
  },
  {
    q: "What do I do first?",
    a: "Sign in, add the profile, and fill the must-haves. Home shows what is still open. When the profile is live, look in Discover.",
  },
  {
    q: "What if nobody replies?",
    a: "Leave the interest. Families answer in their own time. Shortlist them if you want to return, and keep looking. Do not send the same interest again.",
  },
  {
    q: "When can we talk?",
    a: "Send an interest. When it is accepted, the chat opens. Writing needs a live plan, the welcome gift or a paid plan. If the chat says paused, earlier messages stay and new ones wait.",
  },
  {
    q: "How do shortlist and block work?",
    a: "Shortlist keeps a profile under Account so you can return. That family is told. Block removes them from your Discover. Unblock any time from Blocked profiles.",
  },
  {
    q: "How does a plan work?",
    a: "A new profile includes a 61-day welcome gift. A paid plan replaces that clock. With the must-haves done, a live plan opens education, family, kundali, extra photos, and contact.",
  },
  {
    q: "What does Live mean?",
    a: "The profile can appear in Discover. Until then it may be in review, on hold, or a draft. You can still open your own profile.",
  },
  {
    q: "What is Marriage fixed, and what is Delete?",
    a: "Marriage fixed is for when you are engaged or married. The profile leaves Discover and we keep it. Delete removes the profile. Both sit under Account, This profile.",
  },
  {
    q: "A page did not respond. What do I do?",
    a: "Open it once more. If it still sits still, use Help and name the page. We read every note.",
  },
  {
    q: "How do we reach you?",
    a: "Open the Help tab and write in your own words. Or use Account, Help and support. The reply is under Your requests.",
  },
  {
    q: "Who runs Marriage Connect?",
    a: "A small team has started this as a business we mean to keep. Families use the house. A plan fee pays for the work. We are still learning, and a note on Help reaches us.",
  },
];

function FaqList() {
  return (
    <section className="faq-block" id="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">FAQs</h2>
      <div className="faq-list">
        {FAQS.map((item) => (
          <details key={item.q} className="faq-item">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function HelpContent({ user, desk }: { user: boolean; desk: boolean }) {
  return (
    <div className="about-tab-panel" role="tabpanel" aria-label="Help and contact">
      <div className="help-genz-grid">
        <aside className="help-genz-side">
          <div className="help-genz-note">
            <span aria-hidden>💌</span>
            <h2>We&apos;ve got you</h2>
            <p>Write in your own words. Short answers are on the FAQs tab.</p>
            <Link href="/about?tab=requests" className="help-genz-link">
              {user ? "See your requests →" : "Sign in to see requests →"}
            </Link>
          </div>
          <ul className="help-genz-topics" aria-label="Popular help topics">
            <li><span aria-hidden>🪄</span><div><b>Profile setup</b><small>Make a strong first impression</small></div></li>
            <li><span aria-hidden>🔒</span><div><b>Safety &amp; privacy</b><small>Keep your details in your control</small></div></li>
            <li><span aria-hidden>💬</span><div><b>Matches &amp; chats</b><small>Help with introductions</small></div></li>
          </ul>
          <p className="help-genz-legal">
            Need policy details? Read our{" "}
            <Link href="/privacy">Privacy Policy</Link>,{" "}
            <Link href="/terms">Terms</Link>, or{" "}
            <Link href="/community-rules">Community Rules</Link>.
          </p>
        </aside>
        <div className={`${cardClass} help-genz-form-card`}>
          {desk ? (
            <div className="help-genz-form-head">
              <span aria-hidden>✦</span>
              <div>
                <p>Staff</p>
                <h2>Members write the requests</h2>
                <p>Staff and admin do not raise a request here. Open Requests to take one and follow it.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="help-genz-form-head">
                <span aria-hidden>✦</span>
                <div><p>Send a note</p><h2>How can we help?</h2></div>
              </div>
              <ContactForm />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Combined page ───────────────────────────────────────── */
export function AboutHelpTabs({
  user,
  desk = false,
  meId = null,
  status = "new",
  requests = [],
  requestsLoaded = false,
}: {
  user: boolean;
  desk?: boolean;
  meId?: string | null;
  status?: string;
  requests?: MemberSupportRequest[];
  requestsLoaded?: boolean;
}) {
  const router = useRouter();
  const params  = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const next = parseTab(params.get("tab"));
    return desk && next !== "faq" ? "about" : next;
  });

  useEffect(() => {
    const next = parseTab(params.get("tab"));
    setTab(desk && next !== "faq" ? "about" : next);
  }, [params, desk]);

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    if (t === "requests" && user) {
      router.push(desk ? `/about?tab=requests&status=${status}` : "/about?tab=requests");
      return;
    }
    setTab(t);
    const url = new URL(window.location.href);
    t === "about" ? url.searchParams.delete("tab") : url.searchParams.set("tab", t);
    window.history.replaceState({}, "", url.toString());
  };

  return (
    <>
      {desk ? null : <TabBar active={tab} onChange={switchTab} requestCount={requests.length} />}
      {tab === "faq" ? null : desk || tab === "about" ? <AboutContent user={user} /> : null}
      {!desk && tab === "help" ? <HelpContent user={user} desk={desk} /> : null}
      {!desk && tab === "requests" ? (
        <RequestsContent user={user} requests={requests} desk={desk} meId={meId} status={status} />
      ) : null}
      {tab === "faq" ? <FaqList /> : null}
    </>
  );
}
