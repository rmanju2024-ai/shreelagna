import { describe, expect, it } from "vitest";
import { displayFirstName } from "@/lib/profile/options";

describe("chat thread peer label", () => {
  it("keeps only the first name for the conversation header", () => {
    expect(displayFirstName("Priya Sharma")).toBe("Priya");
    expect(displayFirstName("  Ananya  Rao  ")).toBe("Ananya");
    expect(displayFirstName("Match")).toBe("Match");
    expect(displayFirstName(null)).toBe("Member");
    expect(displayFirstName(undefined)).toBe("Member");
  });
});
