import { describe, expect, it } from "vitest";
import { profileSwitchReturnPath } from "./switch-return";

describe("profileSwitchReturnPath", () => {
  it("lands on the Inbox list when switching away from a thread", () => {
    expect(profileSwitchReturnPath("/app/chat/abc-123")).toBe("/app/chat");
    expect(profileSwitchReturnPath("/app/chat/abc-123?tab=x")).toBe("/app/chat");
  });

  it("keeps list surfaces that work for any working profile", () => {
    expect(profileSwitchReturnPath("/app/chat")).toBe("/app/chat");
    expect(profileSwitchReturnPath("/browse?view=smart")).toBe("/browse?view=smart");
    expect(profileSwitchReturnPath("/app/interests")).toBe("/app/interests");
    expect(profileSwitchReturnPath("/app/alerts")).toBe("/app/alerts");
  });

  it("avoids browse cards and report pages that belong to the old profile context", () => {
    expect(profileSwitchReturnPath("/browse/profile-1")).toBe("/browse");
    expect(profileSwitchReturnPath("/browse/profile-1/report")).toBe("/browse");
  });

  it("rejects unsafe next values", () => {
    expect(profileSwitchReturnPath("//evil.example")).toBe("/browse");
    expect(profileSwitchReturnPath("https://evil.example")).toBe("/browse");
  });
});
