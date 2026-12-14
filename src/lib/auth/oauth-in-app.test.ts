import { describe, expect, it } from "vitest";
import { oauthAlreadyInApp, oauthClientLooksLikeApk } from "./oauth-in-app";

describe("oauthAlreadyInApp", () => {
  it("treats the Marriage Connect APK WebView as already in the app", () => {
    expect(oauthAlreadyInApp("Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile", "in.marriageconnect.app")).toBe(
      true,
    );
    expect(oauthAlreadyInApp("Mozilla/5.0 (Linux; Android 14; wv) Chrome/120.0.0.0 Mobile", null)).toBe(true);
  });

  it("treats an Android WebView user agent as the APK", () => {
    expect(oauthClientLooksLikeApk("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36")).toBe(true);
    expect(oauthClientLooksLikeApk("Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile Safari/537.36")).toBe(
      false,
    );
  });

  it("does not treat a normal phone Chrome tab as the app", () => {
    expect(oauthAlreadyInApp("Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile Safari/537.36", null)).toBe(
      false,
    );
  });
});
