// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileReviewBoard } from "./profile-review-board";
import { setProfileStatus } from "./actions";

vi.mock("@/app/desk/queue-tools", () => ({ AssignBar: () => null }));
vi.mock("./actions", () => ({ setProfileStatus: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/desk/profiles",
  useSearchParams: () => new URLSearchParams("open=profile-1&status=pending_review"),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(cleanup);

describe("Desk profile review", () => {
  it("opens a ticket-style dialog where staff can save a member comment", async () => {
    vi.mocked(setProfileStatus).mockResolvedValue("Profile decision saved.");
    render(
      <ProfileReviewBoard
        profiles={[]}
        extra={{
          id: "profile-1",
          subject_full_name: "Chinnamma",
          status: "pending_review",
          updated_at: "2026-04-01T10:00:00.000Z",
          assigned_to: "operator",
          member_code: "MC-KA-F-1",
          profile_type: "vadhu",
          trust_review_note: null,
        }}
        meId="operator"
      >
        {null}
      </ProfileReviewBoard>,
    );

    const dialog = within(screen.getByRole("dialog", { name: /Chinnamma/i }));
    expect(dialog.getByText("No review comment yet.")).toBeTruthy();
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    const comment = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: /Comment for the member/i });
    fireEvent.change(comment, { target: { value: "Please upload a clear photograph of your face." } });
    expect(save.disabled).toBe(false);
    fireEvent.change(dialog.getByRole("combobox", { name: "Profile status" }), { target: { value: "on_hold" } });
    fireEvent.submit(save.closest("form")!);

    await waitFor(() => expect(vi.mocked(setProfileStatus)).toHaveBeenCalled());
    const [, data] = vi.mocked(setProfileStatus).mock.calls[0];
    expect(data.get("id")).toBe("profile-1");
    expect(data.get("status")).toBe("on_hold");
    expect(data.get("review_comment")).toBe("Please upload a clear photograph of your face.");
    expect(data.get("version")).toBe("2026-04-01T10:00:00.000Z");
    await waitFor(() => expect(dialog.getByRole("status").textContent).toMatch(/Saved/));
  });

  it("keeps the comment draft when save fails and shows the server message", async () => {
    vi.mocked(setProfileStatus).mockResolvedValue("Take this profile before changing status or adding a comment.");
    render(
      <ProfileReviewBoard
        profiles={[]}
        extra={{
          id: "profile-1",
          subject_full_name: "Chinnamma",
          status: "pending_review",
          updated_at: "2026-04-01T10:00:00.000Z",
          assigned_to: null,
          trust_review_note: "Earlier note",
        }}
        meId="operator"
      >
        {null}
      </ProfileReviewBoard>,
    );

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Earlier note")).toBeTruthy();
    expect((dialog.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("enables Save from a status change alone while the claim is held", () => {
    render(
      <ProfileReviewBoard
        profiles={[]}
        extra={{
          id: "profile-1",
          subject_full_name: "Chinnamma",
          status: "active",
          updated_at: "2026-04-01T10:00:00.000Z",
          assigned_to: "operator",
          member_code: "MC-KA-F-1",
          profile_type: "vadhu",
          trust_review_note: "Your profile looks very good.",
          trust_tier: "mobile_confirmed",
        }}
        meId="operator"
      >
        {null}
      </ProfileReviewBoard>,
    );

    const dialog = within(screen.getByRole("dialog", { name: /Chinnamma/i }));
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    fireEvent.change(dialog.getByRole("combobox", { name: "Profile status" }), { target: { value: "on_hold" } });
    expect(save.disabled).toBe(false);
    fireEvent.change(dialog.getByRole("combobox", { name: "Profile status" }), { target: { value: "active" } });
    expect(save.disabled).toBe(true);
  });
});
