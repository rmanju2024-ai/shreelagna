import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { memberHoldSentence, mediaRejectLabel, parseMediaRejectReason } from "./media-review";

describe("member hold wording", () => {
  it("names the photograph problem and how to go live again", () => {
    expect(memberHoldSentence("blur", true)).toContain("Your listing is on hold.");
    expect(memberHoldSentence("blur", true)).toContain("not clear enough");
    expect(memberHoldSentence("wrong_person", true)).toContain("person named on the profile");
    expect(memberHoldSentence("inappropriate", true)).toContain("not suitable");
    expect(memberHoldSentence("duplicate", true)).toContain("already on the profile");
    expect(memberHoldSentence("hold_intro", true)).toContain("video or voice note");
    expect(memberHoldSentence("other", true)).toContain("could not be published");
    expect(memberHoldSentence(null, true)).toContain("Add a clear photograph");
  });

  it("keeps the rest of the listing visible when another photograph is already live", () => {
    expect(memberHoldSentence("blur", false)).toContain("The rest of the profile stays visible");
    expect(memberHoldSentence("blur", false)).not.toContain("on hold");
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
    expect(home).toContain('aria-label="Important"');
    expect(home).toContain("memberHoldSentence");
    expect(profile).toContain("A photograph was not accepted");
    expect(css).toContain(".home-important");
  });
});
