import { describe, expect, it } from "vitest";
import {
  canEditMemberProfile,
  canReviewMemberProfile,
  houseRoleMark,
  isAdminRole,
  isStaffRole,
} from "./access";

describe("house role mark", () => {
  it("seals admin, staff and member", () => {
    expect(houseRoleMark("admin")).toBe("admin");
    expect(houseRoleMark("service")).toBe("staff");
    expect(houseRoleMark("member")).toBe("member");
    expect(houseRoleMark(null)).toBeNull();
    expect(isStaffRole("service")).toBe(true);
    expect(isStaffRole("member")).toBe(false);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("service")).toBe(false);
  });
});

describe("Desk staff vs admin profile gates", () => {
  const staff = { id: "staff-1", role: "service" as const };
  const admin = { id: "admin-1", role: "admin" as const };
  const memberOwner = { id: "member-1", role: "member" as const };
  const adminOwner = { id: "admin-2", role: "admin" as const };

  it("happy: staff can review and edit ordinary member profiles", () => {
    expect(canReviewMemberProfile(staff, memberOwner)).toBe(true);
    expect(canEditMemberProfile(staff, memberOwner)).toBe(true);
  });

  it("happy: admin can review and edit any profile including admin-owned", () => {
    expect(canReviewMemberProfile(admin, memberOwner)).toBe(true);
    expect(canReviewMemberProfile(admin, adminOwner)).toBe(true);
    expect(canEditMemberProfile(admin, adminOwner)).toBe(true);
  });

  it("unhappy: service staff cannot review or edit admin-owned profiles", () => {
    expect(canReviewMemberProfile(staff, adminOwner)).toBe(false);
    expect(canEditMemberProfile(staff, adminOwner)).toBe(false);
  });

  it("edge: owner can always edit their own file; members cannot review others", () => {
    expect(canEditMemberProfile(memberOwner, memberOwner)).toBe(true);
    expect(canReviewMemberProfile(memberOwner, memberOwner)).toBe(false);
    expect(canEditMemberProfile(staff, null)).toBe(false);
    expect(canReviewMemberProfile(staff, null)).toBe(false);
  });
});
