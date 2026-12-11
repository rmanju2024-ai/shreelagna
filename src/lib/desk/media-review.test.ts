import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { memberHoldGuide, memberHoldSentence, mediaRejectLabel, parseMediaRejectReason } from "./media-review";

describe("member hold wording", () => {
  it("names the photograph problem and how to go live again", () => {
    expect(memberHoldSentence("blur", true)).toBe("Your profile is on hold. Please add a clearer photograph.");
    expect(memberHoldSentence("wrong_person", true)).toBe("Your profile is on hold. Please add the correct photograph.");
    expect(memberHoldSentence("inappropriate", true)).toBe("Your profile is on hold. Please add a suitable photograph.");
    expect(memberHoldSentence("duplicate", true)).toBe("Your profile is on hold. Please replace the repeated photograph.");
    expect(memberHoldSentence("hold_intro", true)).toBe("Your profile is on hold. Please replace the video or voice note.");
    expect(memberHoldSentence("other", true)).toBe("Your profile is on hold. Please add a clear photograph.");
    expect(memberHoldSentence(null, true)).toBe("Your profile is on hold. Please review the latest update.");
  });

  it("tells the member what was rejected and the next step", () => {
    expect(memberHoldGuide("blur", "photo", true)).toEqual({
      text: "Your photograph was not accepted because it is not clear. The profile is on hold. Upload a new photograph.",
      section: "album",
    });
    expect(memberHoldGuide("hold_intro", "video", true).section).toBe("about");
    expect(memberHoldGuide("other", "audio", true)).toEqual({
      text: "Your video or voice note was not accepted. The profile is on hold. Upload another, or write About.",
      section: "about",
    });
    expect(memberHoldGuide("duplicate", "photo", false)).toEqual({
      text: "Your photograph was not accepted because it repeats another photograph. Upload a new photograph.",
      section: "album",
    });
    expect(memberHoldGuide("hold_intro", "photo", false).text).toMatch(/Upload another, or write About/i);
  });

  it("stays to one short line when the listing remains live", () => {
    expect(memberHoldSentence("blur", false)).toBe("Please add a clearer photograph.");
    expect(memberHoldSentence("hold_intro", false)).toBe("Please replace the video or voice note.");
  });

  it("accepts only the house review reasons", () => {
    expect(parseMediaRejectReason("blur")).toBe("blur");
    expect(parseMediaRejectReason("nope")).toBeNull();
    expect(mediaRejectLabel("blur")).toBe("Blurry");
    expect(mediaRejectLabel("missing")).toBe("Needs a look");
  });

  it("writes an alert and a home note when a photograph is not accepted", () => {
    const action = readFileSync(resolve(process.cwd(), "src/app/desk/media/actions.ts"), "utf8");
    const home = readFileSync(resolve(process.cwd(), "src/components/home/home-profiles-board.tsx"), "utf8");
    const profile = readFileSync(resolve(process.cwd(), "src/app/browse/profile-redesign.tsx"), "utf8");
    const css = readFileSync(resolve(process.cwd(), "src/app/theme-genz.css"), "utf8");
    expect(action).toContain('kind: "media_hold"');
    expect(action).toContain("memberHoldSentence");
    expect(home).toContain('aria-label="Important notice"');
    expect(home).toContain("memberHoldGuide");
    expect(home).toContain("Ask staff to look again");
    expect(profile).toContain("PROFILE_FINISH_LINE");
    expect(css).toContain(".home-important");
  });
});
