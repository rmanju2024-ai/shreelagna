import { describe, expect, it } from "vitest";
import { MEMBER_SAFETY_BRIEF, MEMBER_SAFETY_BRIEF_KEY } from "./member-brief";

describe("member safety brief", () => {
  it("keeps a short dismissible key and practical do/don’t lines", () => {
    expect(MEMBER_SAFETY_BRIEF_KEY).toBe("mc-safety-brief-v1");
    expect(MEMBER_SAFETY_BRIEF.dos).toHaveLength(3);
    expect(MEMBER_SAFETY_BRIEF.donts).toHaveLength(3);
    expect(MEMBER_SAFETY_BRIEF.moreHref).toBe("/app/safety");
    expect(MEMBER_SAFETY_BRIEF.donts.join(" ")).toMatch(/mobile|email|WhatsApp/i);
    expect(MEMBER_SAFETY_BRIEF.donts.join(" ")).toMatch(/profile|investigate|trust/i);
    expect(MEMBER_SAFETY_BRIEF.dos.join(" ")).toMatch(/family|MarriageConnect|Block|report/i);
  });
});
