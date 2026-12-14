"use client";

import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/brand";
import { useRouter, useSearchParams } from "next/navigation";
import { GoogleSignIn } from "@/app/login/google-button";
import { FaqList } from "@/app/about/faq";
import { SupportRequests } from "@/app/about/support-requests";
import { ContactForm } from "@/app/contact/contact-form";
import { contactTopic } from "@/lib/desk/contact-topics";
import { isOpenTicket, type MemberSupportRequest } from "@/lib/desk/tickets";
import { TrustPromisePanel } from "@/components/trust-promise";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";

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

function tabHref(tab: Tab, base = "/about") {
  return tab === "about" ? base : `${base}?tab=${tab}`;
}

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
    <div className="about-tabs-bar" role="tablist" aria-label="About and help sections">
      {TABS.map((t, i) => (
        <button
          key={t.id}
          id={`about-tab-${t.id}`}
          type="button"
          role="tab"
          aria-label={t.id === "requests" && requestCount > 0 ? `${t.full} (${requestCount} open)` : t.full}
          aria-selected={active === t.id}
          aria-controls={`about-panel-${t.id}`}
          tabIndex={active === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(event) => {
            const target =
              event.key === "ArrowRight"
                ? (i + 1) % TABS.length
                : event.key === "ArrowLeft"
                  ? (i + TABS.length - 1) % TABS.length
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? TABS.length - 1
                      : null;
            if (target === null) return;
            event.preventDefault();
            document.getElementById(`about-tab-${TABS[target].id}`)?.focus();
          }}
          className="about-tab-btn"
        >
          <span className="about-tab-full">{t.full}</span>
          <span className="about-tab-short">{t.short}</span>
          {t.id === "requests" && requestCount > 0 ? (
            <b className="about-tab-count" aria-hidden>
              {requestCount > 999 ? "999+" : requestCount}
            </b>
          ) : null}
        </button>
      ))}
    </div>
  );
}

function AboutContent({ user }: { user: boolean }) {
  return (
    <>
      <div className="public-card-grid">
        {[
          [
            "Built for Indian families",
            "Create your own matrimonial profile, or help a family member create theirs with their permission. Brides must be 18 or older. Groom profiles must be 21 or older.",
          ],
          [
            "From profile to introduction",
            "Sign in with Google, complete the profile and add a photo. Once it’s live, use Discover to find matches. With an active plan, you can chat after sending an interest, even while it’s pending.",
          ],
          [
            "Share at your own pace",
            "Use Privacy controls to manage photo visibility and contact sharing. Identity verification is optional and is not a background check.",
          ],
          [
            "Registered enterprise",
            "MarriageConnect Matrimonial Service is registered under Udyam as a Micro services enterprise in Bengaluru, Karnataka (UDYAM-KR-03-0776717).",
          ],
        ].map(([t, d]) => (
          <article key={t} className={`${cardClass} public-story-card`}>
            <h2 className="font-[family-name:var(--font-display)]">{t}</h2>
            <p>{d}</p>
          </article>
        ))}
      </div>

      <section className="about-trust" aria-label="Why families trust Marriage Connect">
        <TrustPromisePanel />
      </section>

      {user ? null : (
        <div className="public-cta">
          <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" next="/app" />
        </div>
      )}
    </>
  );
}

function RequestsContent({
  user,
  requests,
  desk,
  requestsError,
  basePath,
}: {
  user: boolean;
  requests: MemberSupportRequest[];
  desk: boolean;
  requestsError: boolean;
  basePath: string;
}) {
  if (desk) {
    return (
      <section className="help-requests">
        <h2>Staff requests</h2>
        <p>Review and respond to all ticket statuses in Desk.</p>
        <Link className={btnPrimary} href="/desk/tickets?status=all">
          Open Desk tickets
        </Link>
      </section>
    );
  }
  return (
    <>
      {user ? (
        <SupportRequests requests={requests} requestsError={requestsError} />
      ) : (
        <section className="help-requests">
          <h2>Your requests</h2>
          <p>Sign in to track requests sent from your account. Guest requests are handled using the contact details provided.</p>
          <div className="public-cta">
            <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" next={tabHref("requests", basePath)} />
          </div>
        </section>
      )}
      <p className="faq-footer">
        <Link href={tabHref("help", basePath)} className={btnGhost} scroll={false}>
          Contact support
        </Link>
        {user ? " For an older request that isn’t listed, mention it when you contact us." : null}
      </p>
    </>
  );
}

function HelpContent({
  user,
  desk,
  topic,
  contactDefaults,
  profileLabel,
  basePath,
}: {
  user: boolean;
  desk: boolean;
  topic: ReturnType<typeof contactTopic>;
  contactDefaults?: { name?: string; email?: string };
  profileLabel?: string | null;
  basePath: string;
}) {
  return (
    <div className={`${cardClass} help-genz-form-card help-centre-card`}>
      <div className="help-centre-head">
        <div className="help-genz-form-head">
          <span aria-hidden>✦</span>
          <div>
            <p>{desk ? "Staff support" : "Member support"}</p>
            <h2>How can we help?</h2>
          </div>
        </div>
        <Link
          className={btnGhost}
          href={desk ? "/desk/tickets?status=all" : tabHref("requests", basePath)}
          scroll={desk ? undefined : false}
        >
          {desk ? "Open Desk tickets" : "Track a request"}
        </Link>
      </div>
      {desk ? (
        <p>View, assign and respond to member tickets in Desk.</p>
      ) : (
        <ContactForm
          key={topic}
          signedIn={user}
          topic={topic}
          defaults={contactDefaults}
          profileLabel={profileLabel}
        />
      )}
      <p className="help-genz-legal help-centre-links">
        <Link href={tabHref("faq", basePath)} scroll={false}>
          FAQs
        </Link>{" "}
        · <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms</Link> ·{" "}
        <Link href="/community-rules">Community Rules &amp; Safety</Link>
        {" · "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      </p>
    </div>
  );
}

export function AboutHelpTabs({
  user,
  desk = false,
  requests = [],
  requestsError = false,
  contactDefaults,
  profileLabel = null,
  basePath = "/about",
}: {
  user: boolean;
  desk?: boolean;
  requests?: MemberSupportRequest[];
  requestsError?: boolean;
  contactDefaults?: { name?: string; email?: string };
  profileLabel?: string | null;
  basePath?: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const tab = parseTab(params.get("tab"));

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    router.replace(tabHref(t, basePath), { scroll: false });
  };

  return (
    <>
      <TabBar
        active={tab}
        onChange={switchTab}
        requestCount={requests.filter(({ status }) => isOpenTicket(status)).length}
      />
      {TABS.map(({ id }) => (
        <div
          key={id}
          id={`about-panel-${id}`}
          className="about-tab-panel"
          role="tabpanel"
          aria-labelledby={`about-tab-${id}`}
          hidden={id !== tab}
          tabIndex={0}
        >
          {id !== tab ? null : id === "about" ? (
            <AboutContent user={user} />
          ) : id === "help" ? (
            <HelpContent
              user={user}
              desk={desk}
              topic={contactTopic(params.get("topic"))}
              contactDefaults={contactDefaults}
              profileLabel={profileLabel}
              basePath={basePath}
            />
          ) : id === "requests" ? (
            <RequestsContent user={user} requests={requests} desk={desk} requestsError={requestsError} basePath={basePath} />
          ) : (
            <FaqList showSupportLinks={!desk} basePath={basePath} />
          )}
        </div>
      ))}
    </>
  );
}
