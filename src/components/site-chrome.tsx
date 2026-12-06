import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { SITE_BRAND, SUPPORT_EMAIL } from "@/lib/brand";
import { BrandCrest } from "@/components/brand-crest";
import { SiteName } from "@/components/site-name";
import { LiveClock } from "@/components/live-clock";
import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { KalyanBanner } from "@/components/home/kalyan-banner";
import { HeaderNav } from "@/components/site-nav";
import { SceneLayer } from "@/components/scene-layer";
import { NavigationFeedback } from "@/components/navigation-feedback";
import { unreadNoticeBadge } from "@/lib/notices/unread-badge";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { SyncSession } from "@/components/sync-session";
import { parseScene, SCENE_COOKIE } from "@/lib/ui/scenes";

export const pageInner = "mx-auto w-full max-w-[115rem] px-6 sm:px-8 lg:px-12";
export const pageFull = pageInner;

export async function readScene() {
  return parseScene((await cookies()).get(SCENE_COOKIE)?.value);
}

async function getChromeAccount() {
  // Both helpers are request-cached, so the header, footer and route can share this lookup.
  const { user, supabase } = await getAuth();
  const me = user && supabase ? await ensureAppUser(supabase, user) : null;
  return { user, supabase, me };
}

async function HeaderNavWithBadges({
  overlay,
  user,
  staff,
  userId,
  needsProfile = false,
}: {
  overlay: boolean;
  user: boolean;
  staff: boolean;
  userId: string;
  needsProfile?: boolean;
}) {
  const badge = await unreadNoticeBadge(userId).catch(() => ({
    chatUnread: 0,
    alertUnread: 0,
    likesPending: 0,
  }));
  return (
    <HeaderNav
      overlay={overlay}
      user={user}
      staff={staff}
      chatUnread={badge.chatUnread}
      alertUnread={badge.alertUnread}
      likesPending={badge.likesPending}
      needsProfile={needsProfile}
    />
  );
}

export async function SiteHeader({ overlay = false, glass = false }: { overlay?: boolean; glass?: boolean }) {
  const { user, supabase, me } = await getChromeAccount();
  const staff = isStaffRole(me?.role);
  const userId = me?.id ?? null;
  let needsProfile = false;
  if (supabase && me && !staff) {
    const listed = await listOwnProfiles(supabase, me.id);
    needsProfile = listed.length === 0;
  }
  const nav = (
    <HeaderNav overlay={overlay} user={Boolean(user)} staff={staff} needsProfile={needsProfile} chatUnread={0} alertUnread={0} likesPending={0} />
  );

  return (
    <header
      className={
        overlay
          ? "absolute inset-x-0 top-0 z-50 w-full border-b border-white/15 bg-gradient-to-b from-black/70 via-black/35 to-transparent"
          : glass
            ? "sticky top-0 z-40 w-full border-b border-[var(--gold)]/25 bg-[var(--paper)]/92"
            : "sticky top-0 z-40 w-full border-b border-[var(--stroke)]/80 bg-[var(--paper)]"
      }
    >
      <div className={`${pageInner} site-head-inner flex min-h-24 items-center justify-between gap-4 py-3 sm:min-h-[6.5rem]`}>
        <div className="site-head-brand flex min-w-0 items-center gap-3 sm:gap-6">
          <BrandMark light={overlay} />
          <LiveClock light={overlay} />
        </div>
        <SyncSession guest={!user} />
        {userId ? (
          <Suspense fallback={nav}>
            <HeaderNavWithBadges overlay={overlay} user staff={staff} userId={userId} needsProfile={needsProfile} />
          </Suspense>
        ) : (
          nav
        )}
      </div>
    </header>
  );
}

export function HeaderSkeleton({ overlay }: { overlay: boolean }) {
  return (
    <header
      className={
        overlay
          ? "absolute inset-x-0 top-0 z-50 w-full border-b border-white/15"
          : "sticky top-0 z-40 w-full border-b border-[var(--gold)]/25 bg-[var(--paper)]/92"
      }
    >
      <div className={`${pageInner} site-head-inner flex min-h-24 items-center gap-4 py-3 sm:min-h-[6.5rem]`}>
        <BrandMark light={overlay} />
      </div>
    </header>
  );
}

export async function SiteFooter({ glass = false }: { glass?: boolean }) {
  const { user, me } = await getChromeAccount();
  const staff = isStaffRole(me?.role);

  return (
    <footer
      className={`site-footer ${
        glass
          ? "relative z-20 w-full border-t border-[var(--gold)]/30 bg-[#3f0e0d]/70 backdrop-blur-xl"
          : "relative z-20 w-full border-t border-[var(--gold)]/35 bg-[#3f0e0d]"
      }`}
    >
      <div className={`${pageInner} site-footer-inner`}>
        <div className="site-footer-brand-block">
          <Link href="/" className="site-footer-brand" aria-label={`${SITE_BRAND} home`}>
            <BrandCrest />
            <SiteName light />
          </Link>
          <p className="site-footer-tag">Love begins here</p>
        </div>
        <nav className="site-footer-cols" aria-label="Footer">
          <div className="site-footer-explore">
            <h2>Explore</h2>
            <ul>
              <li><Link href="/about">About</Link></li>
              <li>
                {user ? (
                  <Link href="/app/plans" prefetch={false}>Plans</Link>
                ) : (
                  <Link href="/login?next=/app/plans" prefetch={false}>Sign in to view plans</Link>
                )}
              </li>
            </ul>
          </div>
          <div>
            <h2>Support</h2>
            <ul>
              <li><Link href="/about?tab=faq">FAQs</Link></li>
              {staff ? (
                <li><Link href="/desk/tickets?status=all" prefetch={false}>Desk Tickets</Link></li>
              ) : (
                <>
                  <li><Link href="/about?tab=help">Contact support</Link></li>
                  <li><Link href="/about?tab=requests" prefetch={false}>Your Requests</Link></li>
                </>
              )}
              <li>
                <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              </li>
            </ul>
          </div>
          <div>
            <h2>Trust &amp; Policies</h2>
            <ul>
              <li><Link href="/community-rules">Community Rules &amp; Safety</Link></li>
              <li><Link href="/terms">Terms of Use</Link></li>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/verification">Verification Standard</Link></li>
              <li><Link href="/refunds">Refund Policy</Link></li>
            </ul>
          </div>
        </nav>
        <p className="site-footer-legal">
          <span className="site-footer-age">Bride profiles: 18+ · Groom profiles: 21+</span>
          <span className="site-footer-legal-sep" aria-hidden>
            ·
          </span>
          <span className="site-footer-legal-name">MarriageConnect Matrimonial Service</span>
          <span className="site-footer-legal-sep" aria-hidden>
            ·
          </span>
          <span>
            Udyam{" "}
            <a
              className="site-footer-udyam"
              href="https://udyamregistration.gov.in"
              target="_blank"
              rel="noopener noreferrer"
            >
              UDYAM-KR-03-0776717
            </a>
          </span>
          <span className="site-footer-legal-sep" aria-hidden>
            ·
          </span>
          <span>Micro · Bengaluru, Karnataka</span>
        </p>
      </div>
    </footer>
  );
}

export async function PageShell({
  children,
  bleed = false,
  full = false,
  overlay = false,
  atmosphere,
}: {
  children: React.ReactNode;
  bleed?: boolean;
  full?: boolean;
  overlay?: boolean;
  atmosphere?: boolean;
}) {
  const scene = await readScene();
  const showAtmosphere = atmosphere === true;
  return (
    <div className={`relative flex min-h-dvh w-full flex-col page-scene is-${scene}`}>
      <NavigationFeedback />
      <SceneLayer initial={scene} />
      {showAtmosphere ? (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <KalyanBanner intensity="wash" />
        </div>
      ) : null}
      <Suspense fallback={<HeaderSkeleton overlay={overlay} />}>
        <SiteHeader overlay={overlay} glass={!overlay} />
      </Suspense>
      <main
        className={
          bleed
            ? "app-main is-bleed relative z-10 flex w-full flex-1 flex-col"
            : full
              ? `${pageFull} app-main relative z-10 flex w-full flex-1 flex-col py-5`
              : `${pageInner} app-main relative z-10 flex w-full flex-1 flex-col py-8 sm:py-12`
        }
      >
        {children}
      </main>
      <SiteFooter glass />
    </div>
  );
}
