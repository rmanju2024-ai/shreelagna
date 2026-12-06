import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const genz = readFileSync(resolve(process.cwd(), "src/app/theme-genz.css"), "utf8");
const search = readFileSync(resolve(process.cwd(), "src/app/search-modern.css"), "utf8");
const salon = readFileSync(resolve(process.cwd(), "src/app/app/chat/salon-chat.css"), "utf8");

describe("laptop website browsing layout", () => {
  it("keeps Discover tabs with a toolbar filter control", () => {
    expect(search).toContain(".sx-discover-toolbar");
    expect(search).toContain(".sx-discover-filter");
    expect(search).toContain(".sx-tabs");
    expect(search).toContain(".sx-journey");
  });

  it("keeps Discover tabs as equal 3D tiles with embossed titles", () => {
    expect(search).toContain(".app-main .sx-tabs.is-3d");
    expect(search).toContain(".app-main .sx-tab.is-3d.is-on");
    expect(search).toContain("3D embossed lettering");
    expect(search).toContain("line-clamp: 2");
    expect(search).toContain("min-height: 4.15rem");
    expect(search).toContain(".sx-tab.is-3d.is-smart:not(.is-on)");
    expect(search).toContain(".sx-tab.is-3d.is-kundali:not(.is-on)");
    expect(search).toContain(".sx-tab.is-3d.is-nearby:not(.is-on)");
    expect(search).toContain(".sx-tab.is-3d.is-community:not(.is-on)");
    expect(search).toContain(".sx-tab.is-3d.is-filter:not(.is-on)");
    expect(search).toContain(".sx-tab.is-3d.is-filter.is-on");
    expect(search).toMatch(/\.sx-tab\.is-3d\.is-on[\s\S]*color:\s*#fff8e7/);
    expect(genz).toContain(".app-main .sx-tab.is-on:not(.is-3d)");
    expect(genz).toContain(".sx-tab:not(.is-3d) em");
  });

  it("lays Discover cards as a results list under the active tab", () => {
    expect(search).toContain("grid-template-columns: repeat(auto-fill, minmax(16.5rem, 1fr))");
    expect(search).toContain(".sx-grid.is-results-list");
    expect(search).toContain(".sx-card-name");
    expect(search).toContain(".sx-discover-panel");
  });

  it("pins the footer to the bottom of short laptop pages", () => {
    expect(genz).toContain(".page-scene-body");
    expect(genz).toContain("min-height: 100dvh");
    expect(genz).toContain(".page-scene > .site-footer {");
    expect(genz).toContain("margin-top: auto");
  });

  it("pins laptop navigation in the header instead of a phone dock", () => {
    expect(genz).toContain(".site-head-inner > .site-nav {");
    expect(genz).toContain("position: static");
    expect(genz).toContain("max-width: min(100%, 36rem)");
  });

  it("styles family chat as a salon note, not a green messenger", () => {
    expect(genz).toContain("Bright round chat, JioChat manner");
    expect(salon).toContain(".salon-slip");
    expect(salon).toContain("overflow-wrap: anywhere");
    expect(salon).toContain(".salon-plan-go");
    expect(salon).not.toContain("#25d366");
    expect(salon).not.toContain("#d9fdd3");
    expect(salon).not.toContain("#00a884");
  });

  it("does not force laptop pages into a single column outside the phone breakpoint", () => {
    const beforePhone = genz.slice(0, genz.indexOf("@media (max-width: 820px)"));
    expect(beforePhone).not.toContain("grid-template-columns: 1fr !important");
    expect(search).toContain("repeat(auto-fill, minmax(16.5rem, 1fr))");
  });
});
