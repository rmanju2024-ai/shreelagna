"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GoogleSignIn } from "@/app/login/google-button";
import { FaqList } from "@/app/about/faq";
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
}: {
  user: boolean;
  desk?: boolean;
  meId?: string | null;
  status?: string;
  requests?: MemberSupportRequest[];
}) {
  const router = useRouter();
  const requestedTab = parseTab(useSearchParams().get("tab"));
  const tab = desk && requestedTab !== "faq" ? "about" : requestedTab;

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    if (t === "requests" && user) {
      router.push(desk ? `/about?tab=requests&status=${status}` : "/about?tab=requests");
      return;
    }
    const url = new URL(window.location.href);
    if (t === "about") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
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
      {tab === "faq" ? (
        <div className="about-tab-panel" role={desk ? undefined : "tabpanel"} aria-label={desk ? undefined : "FAQs"}>
          <FaqList showSupportLinks={!desk} />
        </div>
      ) : null}
    </>
  );
}
