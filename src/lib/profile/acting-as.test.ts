import { describe, expect, it } from "vitest";
import { actingAsBarVisible } from "./acting-as";

describe("actingAsBarVisible", () => {
  it("shows on Discover list, Inbox surfaces, and Shortlist", () => {
    expect(actingAsBarVisible("/browse")).toBe(true);
    expect(actingAsBarVisible("/app/interests")).toBe(true);
    expect(actingAsBarVisible("/app/interests/all")).toBe(true);
    expect(actingAsBarVisible("/app/chat")).toBe(true);
    expect(actingAsBarVisible("/app/chat/thread")).toBe(true);
    expect(actingAsBarVisible("/app/alerts")).toBe(true);
    expect(actingAsBarVisible("/app/shortlist")).toBe(true);
  });

  it("hides on profile detail and other chrome so Close / Switch do not cover the page", () => {
    expect(actingAsBarVisible("/browse/abc")).toBe(false);
    expect(actingAsBarVisible("/")).toBe(false);
    expect(actingAsBarVisible("/app")).toBe(false);
    expect(actingAsBarVisible("/app/account")).toBe(false);
    expect(actingAsBarVisible("/app/profiles/x")).toBe(false);
    expect(actingAsBarVisible("/about")).toBe(false);
    expect(actingAsBarVisible("/login")).toBe(false);
    expect(actingAsBarVisible(null)).toBe(false);
  });
});
