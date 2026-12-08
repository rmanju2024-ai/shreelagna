import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const genz = readFileSync(resolve(process.cwd(), "src/app/theme-genz.css"), "utf8");
const globals = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const sw = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
const layout = readFileSync(resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
const install = readFileSync(resolve(process.cwd(), "src/components/install-app.tsx"), "utf8");
const login = readFileSync(resolve(process.cwd(), "src/app/login/page.tsx"), "utf8");

describe("mobile + laptop surface contracts", () => {
  it("keeps one phone breakpoint (820) with safe-area dock clearance", () => {
    expect(genz).toContain("@media (max-width: 820px)");
    expect(genz).toContain("--mobile-dock-clear: calc(4.65rem + env(safe-area-inset-bottom, 0px))");
    expect(genz).toContain(".page-scene");
    expect(genz).toContain("padding-bottom: var(--mobile-dock-clear)");
  });

  it("pins the phone dock outside the sticky header on first paint", () => {
    expect(genz).toContain("display: contents");
    expect(genz).toContain(".site-topbar > .site-nav");
    expect(genz).toContain(".page-scene > .site-nav");
    expect(layout).toContain("--mobile-dock-clear");
    expect(layout).toContain("display:contents");
  });

  it("stacks Desk to one column and keeps 44px chips on phones", () => {
    expect(genz).toContain("@media (max-width: 899px)");
    expect(genz).toContain(".desk-board { display: grid; grid-template-columns: minmax(0, 1fr); }");
    expect(genz).toMatch(/\.desk-menu-chip \{[^}]*min-height: 44px/);
    expect(genz).toContain(".desk-id-search");
    expect(genz).toContain("flex-direction: column");
  });

  it("keeps profile wizard steps scrollable and actions above the dock on phones", () => {
    expect(genz).toContain(".profile-wizard-steps");
    expect(genz).toContain("overflow-x: auto");
    expect(genz).toContain(".profile-wizard-actions");
    expect(genz).toContain("bottom: var(--mobile-dock-clear)");
  });

  it("keeps login as a two-column laptop layout and single-column phone stack", () => {
    expect(login).toContain("login-genz");
    expect(login).toContain("lg:grid-cols-2");
    expect(login).toContain("Continue with Google");
    expect(genz).toMatch(/@media \(max-width: 820px\)[\s\S]*\.login-genz/);
  });

  it("shares the same origin session between PWA install and browser", () => {
    expect(install).toContain("serviceWorker.register(\"/sw.js\"");
    expect(install).toContain("display-mode: standalone");
    expect(sw).toContain('event.request.mode !== "navigate"');
    expect(sw).toContain("fetch(event.request)");
    expect(layout).toContain('viewportFit: "cover"');
    expect(layout).toContain("device-width");
  });

  it("uses 16px inputs on phones to avoid iOS zoom and keeps laptop form grids", () => {
    expect(genz).toContain("font-size: 16px !important");
    expect(globals).toContain("@media (min-width: 640px)");
    expect(globals).toContain("@media (min-width: 1024px)");
    expect(globals).toContain(".form-fields");
  });
});
