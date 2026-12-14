import { describe, expect, it } from "vitest";
import {
  apkCustomSchemeUrl,
  apkIntentUrl,
  apkResumeHtml,
  shouldHandOffToApk,
} from "./apk-oauth-return";

describe("apk oauth return", () => {
  it("hands Chrome back to the APK after Google, not when already in the WebView", () => {
    expect(
      shouldHandOffToApk({ wantsApp: true, alreadyInApp: false, openedByApp: false, webFallback: false }),
    ).toBe(true);
    expect(
      shouldHandOffToApk({ wantsApp: true, alreadyInApp: true, openedByApp: false, webFallback: false }),
    ).toBe(false);
    expect(
      shouldHandOffToApk({ wantsApp: false, alreadyInApp: false, openedByApp: false, webFallback: false }),
    ).toBe(false);
  });

  it("builds an intent that names the Capacitor package", () => {
    const url = apkIntentUrl("code/1", "g.abc");
    expect(url.startsWith("intent://www.marriageconnect.in/auth/callback?")).toBe(true);
    expect(url).toContain("package=in.marriageconnect.app");
    expect(url).toContain("scheme=https");
    expect(url).toContain("inapp=1");
    expect(apkCustomSchemeUrl("code/1", "g.abc")).toMatch(/^marriageconnect:\/\/auth\/callback\?/);
  });

  it("renders a page the user can tap if Chrome blocks auto-open", () => {
    const html = apkResumeHtml("abc", "g.state");
    expect(html).toContain("Open Marriage Connect");
    expect(html).toContain("in.marriageconnect.app");
    expect(html).toContain("marriageconnect://auth/callback");
  });
});
