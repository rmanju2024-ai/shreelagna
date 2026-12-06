import { describe, expect, it } from "vitest";
import { canClaimDeskWork, canEditDeskWork, deskAssigneeGate, deskClaimHint, deskWorkOwner } from "./claim";
import { isClosedDeskStatus } from "./sla";

describe("desk claim gate", () => {
  it("blocks Take this on closed verification, ticket, and safety rows", () => {
    expect(canClaimDeskWork("verification", "approved")).toBe(false);
    expect(canClaimDeskWork("verification", "rejected")).toBe(false);
    expect(canClaimDeskWork("verification", "withdrawn")).toBe(false);
    expect(canClaimDeskWork("ticket", "done")).toBe(false);
    expect(canClaimDeskWork("safety", "resolved")).toBe(false);
    expect(canClaimDeskWork("verification", "in_review")).toBe(true);
    expect(canClaimDeskWork("ticket", "new")).toBe(true);
    expect(canClaimDeskWork("profile", "active")).toBe(true);
  });

  it("treats withdrawn as closed for SLA chips", () => {
    expect(isClosedDeskStatus("withdrawn")).toBe(true);
  });

  it("only lets the assignee edit status and notes", () => {
    expect(deskWorkOwner(null, "staff")).toBe("unassigned");
    expect(deskWorkOwner("staff", "staff")).toBe("mine");
    expect(deskWorkOwner("other", "staff")).toBe("other");
    expect(canEditDeskWork(null, "staff")).toBe(false);
    expect(canEditDeskWork("staff", "staff")).toBe(true);
    expect(deskClaimHint(null, "staff")).toMatch(/Take this first/);
    expect(deskClaimHint("other", "staff")).toMatch(/assigned staff member/);
    expect(deskClaimHint("staff", "staff")).toBeNull();
    expect(deskAssigneeGate(null, "staff")).toBe("unassigned");
    expect(deskAssigneeGate("staff", "staff")).toBe("ok");
    expect(deskAssigneeGate("other", "staff")).toBe("held");
  });
});
