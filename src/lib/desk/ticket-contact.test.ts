import { describe, expect, it } from "vitest";
import {
  contactNameFallbackFromProfile,
  ticketContactName,
  ticketProfileLabel,
} from "./ticket-contact-label";

describe("ticket contact identity", () => {
  it("prefers account / Google name over email local-part", () => {
    expect(ticketContactName({
      displayName: "Priya Sharma",
      email: "priya@example.test",
      userMetadataName: "Google Name",
    })).toBe("Priya Sharma");
    expect(ticketContactName({
      displayName: " ",
      email: "member@example.test",
      userMetadataName: "Krishna Parent",
    })).toBe("Krishna Parent");
    expect(ticketContactName({ email: "care.user@example.test" })).toBe("care.user");
  });

  it("keeps profile label separate from contact name", () => {
    expect(ticketProfileLabel({
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-36957",
    })).toBe("Ananya Rao · MC-IN-F-36957");
    expect(ticketProfileLabel({ profile_code: "MC-IN-M-1" })).toBe("MC-IN-M-1");
    expect(ticketProfileLabel({})).toBeNull();
  });

  it("uses profile first name only as a last-resort contact prefill", () => {
    expect(contactNameFallbackFromProfile("Ananya Rao")).toBe("Ananya");
    expect(contactNameFallbackFromProfile("   ")).toBe("");
  });
});
