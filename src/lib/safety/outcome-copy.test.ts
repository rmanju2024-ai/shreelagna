import { describe, expect, it } from "vitest";
import {
  safetyChatFrozenBanner,
  safetyChatFrozenCopy,
  safetyMatchHeldBanner,
  safetyMatchHeldCopy,
  safetyProfileHiddenCopy,
} from "./outcome-copy";

describe("safety outcome copy", () => {
  it("never mentions the reporter or desk notes", () => {
    const samples = [
      safetyChatFrozenCopy("/app/chat/t1"),
      safetyMatchHeldCopy(),
      safetyProfileHiddenCopy("p1"),
      { title: "", body: safetyChatFrozenBanner() },
      { title: "", body: safetyMatchHeldBanner() },
    ];
    for (const sample of samples) {
      expect(sample.body).not.toMatch(/report(er|ed)|staff note|desk|admin|who filed/i);
      expect(sample.title).not.toMatch(/report(er|ed)|staff note/i);
    }
  });

  it("explains pause without mentioning deletion", () => {
    expect(safetyProfileHiddenCopy("p1").body).not.toMatch(/deleted/i);
    expect(safetyProfileHiddenCopy("p1").body).toMatch(/off Discover/i);
    expect(safetyChatFrozenBanner()).toMatch(/safety concern/i);
  });
});
