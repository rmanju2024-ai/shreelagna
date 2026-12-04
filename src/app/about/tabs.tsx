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
    a: "A place for Indian families to find a bride or groom. Love begins here. You sign in with Gmail, write a profile, and meet families who are ready.",
  },
  {
    q: "What do I do first?",
    a: "Sign in, add the profile, and fill the must-haves. Home shows what is still open. When the profile is live, Discover is where you look.",
  },
  {
    q: "What if nobody replies to our interest?",
    a: "Leave it. Families answer in their own time. You can shortlist them and look at others. There is no need to send the same interest again.",
  },
  {
    q: "What if a chat goes quiet?",
    a: "A quiet chat is still yours. Read it under Inbox, Chats. Write again when you have a live plan. If it says paused, wait until it opens.",
  },
  {
    q: "What if a page does not load or a button does nothing?",
    a: "Wait a moment and open it once more. If it still sits still, write to us from Help and say which page it was. We read every note.",
  },
  {
    q: "How do we reach you?",
    a: "Open the Help tab and write in your own words. Or use Account, Help and support. Then watch Your requests for the reply.",
  },
  {
    q: "What is Home for?",
    a: "Home is your own desk. You see your profiles, important notices, and a way back into Discover.",
  },
  {
    q: "How does Discover work?",
    a: "Discover shows families of the opposite type. Ten profiles appear on a page. View all keeps going through the rest.",
  },
  {
    q: "What sits in Inbox?",
    a: "Chats, interests, and alerts. You can keep every conversation. Alerts stay for six months, then they are removed.",
  },
  {
    q: "When can we write in a chat?",
    a: "A live plan lets you write. If a chat says it is paused, earlier messages stay, and new ones wait until it opens again.",
  },
  {
    q: "What is in Account?",
    a: "Your profile, shortlist, blocked list, and settings. Your own profile opens even when it is not live yet.",
  },
  {
    q: "How does the welcome gift work?",
    a: "A new profile includes a 61-day welcome gift. A paid live plan replaces that clock and keeps the full story open.",
  },
  {
    q: "What does a live plan open?",
    a: "Education, family, kundali, extra photos, video, voice, and contact, once your must-haves are complete.",
  },
  {
    q: "How do I shortlist a profile?",
    a: "Open the profile and shortlist it. It stays under Account, Shortlist, so you can come back. That family is told you shortlisted them.",
  },
  {
    q: "How do I block a profile?",
    a: "Open the profile and block it. They leave your Discover and your chats stay read-only. The list is under Account, Blocked profiles. Unblock any time.",
  },
  {
    q: "When can we talk to another family?",
    a: "Send an interest first. When it is accepted, chat opens. Writing needs a live plan, either the welcome gift or a paid plan.",
  },
  {
    q: "How do interests work?",
    a: "Inbox, Interests shows who wrote to you and whom you wrote to. Accept one to open a chat. There is no cap. The list turns a page at a time.",
  },
  {
    q: "How do I see who viewed us?",
    a: "Open Inbox, Interests. Who viewed you is listed there.",
  },
  {
    q: "Why can I read a chat but not write?",
    a: "The welcome gift or paid plan has ended, or the chat is paused. Earlier messages stay. New messages wait until a live plan is on, or until a paused chat opens again.",
  },
  {
    q: "How do I share our phone number?",
    a: "Contact opens with a live plan, after your must-haves are complete. You choose when to release the number. It is not shown on the public card.",
  },
  {
    q: "Can I hide our photos?",
    a: "Yes. Account, Privacy controls. A hidden photo stays off Discover until you show it.",
  },
  {
    q: "What does Live profile mean?",
    a: "Staff have marked the profile live, so it can appear in Discover. Until then it can stay in review, on hold, or as a draft. You can still open your own profile.",
  },
  {
    q: "What is verification?",
    a: "An optional check of name, age, and date of birth. Documents are removed after review. The profile can be used without it.",
  },
  {
    q: "How do I contact you?",
    a: "Open Help and write in your own words. Follow it under Your requests. You can also write from Account, Help and support.",
  },
  {
    q: "How long do alerts stay?",
    a: "Six months. After that they are removed. Chat messages are not removed on that clock.",
  },
  {
    q: "What is Marriage fixed?",
    a: "Use it when you are engaged or married. The profile leaves Discover. We keep it so we can greet you. It is under Account, This profile.",
  },
  {
    q: "What is Delete profile?",
    a: "Delete removes the profile. Use it only when you do not want it kept. Marriage fixed is the choice when the wedding is settled.",
  },
  {
    q: "Who is this for?",
    a: "Indian families, adults only. A parent or the bride or groom can sign in with Gmail and write the profile.",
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
