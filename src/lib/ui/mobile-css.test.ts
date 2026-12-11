import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/app/theme-genz.css"), "utf8");
const searchCss = readFileSync(resolve(process.cwd(), "src/app/search-modern.css"), "utf8");

describe("shared mobile CSS contract", () => {
  it("uses the project phone breakpoint and safe-area bottom navigation", () => {
    expect(css).toContain("@media (max-width: 820px)");
    expect(css).toContain("env(safe-area-inset-bottom)");
    expect(css).toContain("bottom: 0 !important");
    expect(css).toContain("body > .site-nav.is-mobile-dock");
    expect(css).toContain(".header-profile-chip {");
    expect(css).toContain("width: max-content !important");
    expect(css).toContain("flex: 0 0 auto !important");
    expect(css).toContain(".site-head-brand .brand-wordmark {");
    expect(css).toContain("display: flex !important");
    expect(css).toContain(".site-head-brand .live-clock {");
    expect(css).toContain("white-space: normal !important");
  });

  it("keeps cards and forms inside narrow screens", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr) !important");
    expect(css).toContain("width: 100%; min-width: 0; max-width: 100%");
    expect(css).toContain("overflow-x: auto");
  });

  it("provides touch-size controls and a scrollable More sheet", () => {
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("body > .nav-menu.is-mobile-sheet");
    expect(css).toContain("z-index: 12050 !important");
    expect(css).toContain("body > .nav-menu {");
    expect(css).toContain("overflow-y: auto !important");
  });

  it("hides the phone dock for chat keyboard whether or not it has portaled yet", () => {
    expect(css).toContain("body.is-chat-keyboard .site-topbar > .site-nav");
    expect(css).toContain("body.is-chat-keyboard .page-scene > .site-nav");
  });

  it("locks the open chat thread viewport so the composer stays above the dock", () => {
    expect(css).toContain(".page-scene:has(.wc-shell.has-thread)");
    expect(css).toContain("height: 100dvh !important");
    expect(css).toMatch(
      /\.page-scene:has\(\.wc-shell\.has-thread\) > \.site-footer \{[^}]*max-height: 0 !important/,
    );
    expect(css).toMatch(/\.wc-shell\.has-thread \.salon-composer[\s\S]*flex: 0 0 auto !important/);
    expect(css).toMatch(/\.wc-shell\.has-thread \.salon-stage[\s\S]*height: 0 !important/);
    // Tabs/Finish banner hide; shell stays in normal flow under brand + Acting as.
    expect(css).toMatch(
      /\.inbox-unified:has\(\.wc-shell\.has-thread\) > \.owner-gate[^}]*display: none !important/,
    );
    expect(css).toMatch(
      /\.inbox-unified:has\(\.wc-shell\.has-thread\) > \.inbox-switcher-wrap[^}]*display: none !important/,
    );
    expect(css).toMatch(
      /\.inbox-unified \.wc-shell\.has-thread \{[^}]*position: relative !important/,
    );
    expect(css).not.toMatch(
      /\.inbox-unified \.wc-shell\.has-thread \{[^}]*position: fixed !important/,
    );
    expect(css).toMatch(
      /\.page-scene:has\(\.wc-shell\.has-thread\)[\s\S]*\.acting-as-bar[^}]*position: relative !important/,
    );
    // Mobile Acting as: never sticky; flex order pins it under the brand on Inbox/etc.
    expect(css).toMatch(
      /\.site-topbar > \.acting-as-bar,\s*\n\s*\.page-scene > \.acting-as-bar \{[^}]*position:\s*relative !important[^}]*order:\s*1/,
    );
    expect(css).toMatch(/\.page-scene > \.page-scene-body \{\s*order:\s*2/);
    expect(css).toMatch(/\.page-scene > \.site-footer \{\s*order:\s*3/);
  });

  it("styles the current Desk queue view and delegates audit table scrolling to its wrapper", () => {
    expect(css).toMatch(/\.desk-queue-views \.is-on \{[^}]*linear-gradient/);
    expect(css).toMatch(/\.desk-queue-views :is\(a, \.is-on\), \.desk-stage \.desk-person-row button \{ min-height: 44px;/);
    expect(css).toMatch(/\.desk-audit-scroll \.desk-audit-table \{ display: table; max-width: none; overflow: visible;/);
  });

  it("keeps Account Hub descriptions readable alongside the request badge on small phones", () => {
    const narrow = css.match(/@media \(max-width: 480px\) \{[\s\S]*?\n\}/g)
      ?.find((block) => block.includes(".account-hub-row"));
    expect(narrow).toMatch(/\.account-hub-row\.has-badge \{[^}]*minmax\(0, 1fr\)/);
    expect(narrow).toMatch(/\.account-hub-row-copy small \{[^}]*display: block;[^}]*overflow: visible;/);
    expect(css).toMatch(/a\.account-hub-owner \{ min-height: 44px;/);
  });

  it("keeps My Profile actions, listing status, scores, and verification on separate phone rows", () => {
    const ownHeader = ".pv-shell .pv-hero.is-own";
    const mobile = searchCss.match(/@media \(max-width: 720px\) \{[\s\S]*?\n\}/g)
      ?.find((block) => block.includes(`${ownHeader} .pv-top-actions.is-own-tools`)) ?? "";
    expect(mobile).toMatch(/\.pv-top-actions\.is-own-tools \{[^}]*grid-row: 3;[^}]*justify-self: stretch;/);
    expect(mobile).toContain(`${ownHeader} .pv-listing { grid-row: 4; }`);
    expect(mobile).toMatch(/\.pv-scores \{[^}]*grid-row: 5;/);
    expect(mobile).toContain(`${ownHeader} .pv-verify-block { grid-row: 6; }`);
    expect(mobile).toMatch(/\.pv-privacy \{[^}]*min-height: 2\.75rem;/);
    // At equal specificity the phone placements must come after the desktop rows.
    const mobileStart = searchCss.indexOf(mobile);
    for (const selector of [".pv-listing", ".pv-verify-block"]) {
      const rule = `${ownHeader} ${selector} {`;
      expect(searchCss.indexOf(rule)).toBeLessThan(mobileStart);
      expect(searchCss.lastIndexOf(rule)).toBe(mobileStart + mobile.indexOf(rule));
    }
  });

  it("keeps Kundali and Profile fit chips on one line on phones and laptops", () => {
    const scores = searchCss.match(/\.pv-shell \.pv-scores \{[^}]+\}/)?.[0] ?? "";
    const chip = searchCss.match(/\.pv-shell \.pv-match-chip \{[^}]+\}/)?.[0] ?? "";
    expect(scores).toContain("grid-column: 1 / -1");
    expect(scores).toContain("flex-wrap: nowrap");
    expect(chip).toContain("white-space: nowrap");
    expect(chip).toContain("flex: 0 0 auto");
  });

  it("fits Help tabs on phones and keeps the request dialog above the dock", () => {
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.about-tabs-bar \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/@media \(max-width: 820px\), \(max-height: 540px\) \{\s*\.help-request-layer \{[^}]*env\(safe-area-inset-bottom\)[^}]*\}\s*\.help-request-modal \{[^}]*max-height: min\(100%, 42rem\)/);
    expect(css).toMatch(/\.help-request-modal \{[^}]*overflow: auto;/);
    const dialogZ = Number(css.match(/\.help-request-layer \{ z-index: (\d+); \}/)?.[1]);
    const dockZ = Number(css.match(/body > \.site-nav\.is-mobile-dock \{[^}]*z-index: (\d+)/)?.[1]);
    expect(dialogZ).toBeGreaterThan(dockZ);
    expect(css).toMatch(/\.help-request-x \{[^}]*width: 44px; height: 44px;/);
  });

  it("allows verification instructions and progress to shrink on the narrowest screens", () => {
    expect(searchCss).toMatch(/\.verify-how\{[^}]*minmax\(min\(100%,11rem\),1fr\)/);
    expect(searchCss).toMatch(/@media \(max-width: 400px\) \{\s*\.verify-panel \{[^}]*overflow-wrap: anywhere;[^}]*\}[^@]*?\.verify-steps \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  });

  it("stacks chat and preserves a visible composer", () => {
    expect(css).toContain(".wc-shell.has-thread .wc-side { display: none; }");
    expect(css).toContain(".wc-pane .wa-composer");
    expect(css).toContain("position: relative");
    expect(css).toContain(".bird-chat-layer");
    expect(css).toContain("padding-bottom: calc(var(--mobile-dock-clear) + var(--bird-kb, 0px))");
    expect(css).toContain("overflow-y: scroll !important");
    expect(css).toContain("-webkit-overflow-scrolling: touch");
    expect(css).toContain(".wc-pane .wa-stage::-webkit-scrollbar-thumb");
  });

  it("keeps a compact footer link grid above the dock and hides only the brand block", () => {
    const mobileFooter = css.match(/@media \(max-width: 820px\) \{[\s\S]*?\n\}/g)
      ?.find((block) => block.includes(".site-footer-brand-block"));
    expect(css).toContain("--mobile-dock-clear: calc(4.65rem + env(safe-area-inset-bottom, 0px))");
    expect(mobileFooter).toContain("padding-bottom: var(--mobile-dock-clear)");
    expect(mobileFooter).toMatch(/\.site-footer-brand-block \{\s*display: none;/);
    expect(mobileFooter).toMatch(/\.site-footer-cols \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    expect(mobileFooter).toMatch(/\.site-footer-cols > div,\s*\.site-footer-explore,\s*\.site-footer-cols ul \{\s*display: contents;/);
    expect(mobileFooter).toMatch(/\.site-footer-cols h2 \{\s*display: none;/);
    expect(mobileFooter).toMatch(/\.site-footer-legal \{[^}]*display: flex/);
    expect(mobileFooter).toMatch(/\.site-footer-inner \{[^}]*minmax\(0, 1fr\)/);
    expect(mobileFooter).toMatch(/\.site-footer-inner \{[^}]*env\(safe-area-inset-left\)[^}]*env\(safe-area-inset-right\)/);
    expect(css).not.toMatch(/\.site-footer(?:-inner|-cols)? \{\s*display: none/);
  });

  it("overrides the legacy vertical Likes tabs with a horizontal strip", () => {
    expect(css).toContain(".inbox-tabs { flex-direction: row !important");
    expect(css).toContain(".inbox-tab-shell");
    expect(css).toContain("scroll-behavior: smooth");
  });

  it("uses one full-width page frame and a mobile-safe theme picker", () => {
    expect(css).toContain(".app-main:not(.is-bleed)");
    expect(css).toContain(".app-main > .sx-stage");
    expect(css).toContain("width: 100%");
    expect(css).toContain(".theme-quick-menu");
    expect(css).toContain("position: fixed");
  });

  it("applies the shared Gen-Z finish across every page family", () => {
    expect(css).toContain("Universal Gen-Z finish");
    expect(css).toContain(".profile-wizard, .profile-readiness, .portrait-group");
    expect(css).toContain(".desk-panel, .desk-admin-block, .desk-break-card");
    expect(css).toContain(".sx-board, .sx-card, .alert-card, .plan-card");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".public-card-grid");
    expect(css).toContain(".login-genz-action");
    expect(css).toContain(".login-genz-visual h1");
    expect(css).toContain(".profile-create-shell");
    expect(css).toContain(".home-value-card");
    expect(css).toContain(".home-value-card.is-sanskar");
    expect(css).toContain(".home-value-card.is-vishwas");
    expect(css).toContain(".home-value-card.is-sambandh");
    expect(css).toContain(".home-steps li.is-share");
    expect(css).toContain(".home-steps li.is-find");
    expect(css).toContain(".home-steps li.is-send");
  });

  it("keeps headings and explanations readable over every scene", () => {
    expect(css).toContain(".sx-hero h1 { color: #6f1d1b");
    expect(css).toContain(".sx-hero-sub { color: color-mix");
    expect(css).toContain("background-color: var(--theme-surface)");
    expect(css).toContain(".plans-welcome-banner");
    expect(css).toContain(".plans-header");
    expect(css).toContain('html[data-scene="wedding"] .app-main');
    expect(css).toContain(".help-requests");
    expect(css).toContain(".app-main .sx-photo img");
    expect(css).toContain("object-position: center 18%");
    expect(css).toContain('html[data-scene="dusk"] .app-main');
    expect(css).toContain('html[data-scene="rain"] .app-main');
    expect(css).toContain(".app-main .settings-page > .sx-hero");
  });

  it("keeps every desk tab and its content inside the viewport", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(css).toContain(".desk-panel > * { min-width: 0; max-width: 100%; }");
    expect(css).toContain(".desk-board > .browse-views");
    expect(css).toContain("overflow-x: auto");
  });

  it("separates analytics categories with responsive themed borders", () => {
    expect(css).toContain('.desk-pulse-group[data-category="new-profiles"]');
    expect(css).toContain('.desk-pulse-group[data-category="total-profiles"]');
    expect(css).toContain('.desk-pulse-group[data-category="tickets"]');
    expect(css).toContain('.desk-pulse-group[data-category="interest"]');
    expect(css).toContain("border-top: 4px solid var(--category)");
  });

  it("has a quiet pan-Bharat wedding banner on the home page", () => {
    expect(css).toContain(".home-language-banner");
    expect(css).toContain(".home-bharat-banner");
    expect(css).toContain(".home-language-still");
  });

  it("uses the same filled 9:10 banner video frame on home, login, and profile create", () => {
    expect(css).toContain(".banner-art-frame");
    expect(css).toMatch(/\.banner-art-frame > \.lotus-lake\s*\{[^}]*aspect-ratio:\s*9\s*\/\s*10;/);
    expect(css).toMatch(/\.lotus-lake :is\(\.home-banner-still, \.lotus-lake-video\)\s*\{[^}]*object-fit:\s*cover;[^}]*object-position:\s*center center;/);
    expect(css).toMatch(/\.banner-art-frame \.lotus-lake :is\(\.home-banner-still, \.lotus-lake-video\)\s*\{[^}]*object-fit:\s*cover;[^}]*object-position:\s*center center;/);
  });

  it("keeps amend-profile tabs thumb-sized and scrollable on phones", () => {
    expect(css).toContain(".profile-wizard-steps.profile-studio-tabs");
    expect(css).toContain("scroll-snap-type: x mandatory");
    expect(css).toContain("min-height: 44px");
  });

  it("keeps catalog, Look filters, public grids, and desk forms one-thumb operable", () => {
    expect(css).toContain("Phone operability: one-thumb reach");
    expect(css).toContain(".plan-edit-stack");
    expect(css).toContain(".browse-filter-dialog");
    expect(css).toContain(".sx-filter-actions");
    expect(css).toContain(".public-card-grid");
    expect(css).toContain(".inbox-board { grid-template-columns: minmax(0, 1fr) !important; }");
    expect(css).toContain("font-size: 16px !important");
    expect(css).toContain(".gz-state-card { width: 100%; max-width: 100%; }");
    expect(css).toContain("overflow-x: clip");
  });
});
