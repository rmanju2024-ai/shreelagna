// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { respondInterest } from "@/app/app/match/actions";
import { InboxBoard } from "./inbox-board";

const push = vi.fn();
const scrollBy = vi.fn();
const scrollIntoView = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/app/app/match/actions", () => ({
  respondInterest: vi.fn(),
}));

afterEach(cleanup);

beforeEach(() => {
  vi.mocked(respondInterest).mockReset();
  push.mockClear();
  scrollBy.mockClear();
  scrollIntoView.mockClear();
  Object.defineProperty(HTMLElement.prototype, "scrollBy", {
    configurable: true,
    value: scrollBy,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
});

describe("Likes sections", () => {
  const note = (id: string) => ({ id, name: `Name ${id}`, when: "today", href: `/browse/${id}` });
  const many = (count: number) => Array.from({ length: count }, (_, i) => note(`n${i}`));

  it("shows every section as its own row with a count", () => {
    render(<InboxBoard received={[]} sent={many(1)} accepted={[]} history={[]} viewed={many(1)} visited={many(1)} />);
    for (const label of ["Received", "Sent", "Accepted", "History", "Who viewed you", "You viewed"]) {
      expect(screen.getAllByRole("heading", { name: label })).toHaveLength(1);
    }
    expect(screen.getAllByText("1 profile")).toHaveLength(3);
    expect(screen.getAllByText("0 profiles")).toHaveLength(3);
  });

  it("previews a window of cards and expands on View all", () => {
    render(<InboxBoard received={[]} sent={many(7)} accepted={[]} history={[]} />);
    expect(screen.getAllByRole("link", { name: /name n\d/i })).toHaveLength(4);
    expect(screen.getByRole("link", { name: /view all 7 profiles/i }).getAttribute("href")).toBe("/app/interests/all?s=sent");
  });

  it("lists one section vertically with Discover-like tabs on View all", () => {
    render(<InboxBoard only="sent" received={many(2)} sent={many(7)} accepted={[]} history={[]} viewed={[]} visited={[]} />);
    expect(screen.getAllByRole("link", { name: /name n\d/i })).toHaveLength(7);
    expect(screen.getByRole("tab", { name: /sent/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: /received/i }).getAttribute("href")).toBe("/app/interests/all?s=received");
    expect(screen.getByRole("heading", { name: "Sent" })).toBeTruthy();
    expect(screen.getByText(/Interests you have sent, awaiting a reply · 7 profiles/i)).toBeTruthy();
    expect(screen.getAllByText("Name n0").length).toBeGreaterThan(0);
  });

  it("keeps the person name in the card body on View all results", () => {
    const { container } = render(
      <InboxBoard
        only="visited"
        received={[]}
        sent={[]}
        accepted={[]}
        history={[]}
        visited={[{ ...note("seen"), city: "Hubballi", state: "Karnataka", education: "M.Tech" }]}
      />,
    );
    const name = container.querySelector(".sx-card-name");
    expect(name?.textContent).toBe("Name seen");
    expect(screen.getByText("Hubballi, Karnataka")).toBeTruthy();
  });

  it("moves a row one card with the arrows", () => {
    render(<InboxBoard received={[]} sent={many(6)} accepted={[]} history={[]} />);
    expect(screen.getByRole("link", { name: /name n0/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show more Sent profiles" }));
    expect(screen.queryByRole("link", { name: /name n0/i })).toBeNull();
    expect(screen.getByRole("link", { name: /name n4/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show previous Sent profiles" }));
    expect(screen.getByRole("link", { name: /name n0/i })).toBeTruthy();
  });

  it("keeps a full usable row after profiles disappear while the row is scrolled", () => {
    const board = (count: number) => <InboxBoard received={[]} sent={many(count)} accepted={[]} history={[]} />;
    const { rerender } = render(board(8));
    const next = screen.getByRole("button", { name: "Show more Sent profiles" });
    for (let i = 0; i < 4; i++) fireEvent.click(next);
    expect(screen.queryByRole("link", { name: "Name n0" })).toBeNull();
    rerender(board(3));
    expect(screen.getAllByRole("link", { name: /name n\d/i })).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Name n0" })).toBeTruthy();
  });

  it("repages when the active page disappears and resets when a different section is selected", () => {
    const board = (only: "sent" | "received", count: number) =>
      <InboxBoard only={only} received={many(21)} sent={many(count)} accepted={[]} history={[]} />;
    const { rerender } = render(board("sent", 21));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Name n20" })).toBeTruthy();
    rerender(board("sent", 20));
    expect(screen.queryByRole("navigation", { name: "Profile pages" })).toBeNull();
    rerender(board("sent", 21));
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    rerender(board("received", 21));
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
  });

  it("offers Accept and Decline on received cards", () => {
    render(<InboxBoard received={many(1)} sent={[]} accepted={[]} history={[]} />);
    expect(screen.getByRole("button", { name: "Accept" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
  });

  it("explains why an interest from a profile under review cannot be answered", () => {
    render(<InboxBoard only="received" received={[{ ...note("review"), profileInReview: true }]}
      sent={[]} accepted={[]} history={[]} />);
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(screen.getByText("You can respond once this profile is live again.")).toBeTruthy();
  });

  it("submits a decline from View all with its return context and prevents a repeat while pending", async () => {
    let finish!: () => void;
    vi.mocked(respondInterest).mockImplementationOnce(() => new Promise<never>((resolve) => {
      finish = () => resolve(undefined as never);
    }));
    render(<InboxBoard only="received" received={many(1)} sent={[]} accepted={[]} history={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    const reason = screen.getByRole("textbox", { name: "Optional reason for them" });
    expect(document.activeElement).toBe(reason);
    fireEvent.change(reason, { target: { value: "Not the right match" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm decline" }));
    await waitFor(() => expect(respondInterest).toHaveBeenCalledTimes(1));
    const [submission] = vi.mocked(respondInterest).mock.calls[0];
    expect(submission.get("inbox_section")).toBe("received");
    expect(submission.get("interest_id")).toBe("n0");
    expect(submission.get("decision")).toBe("declined");
    expect(submission.get("reason")).toBe("Not the right match");
    expect((screen.getByRole("button", { name: "Declining…" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    expect(push).not.toHaveBeenCalled();
    await act(async () => finish());
  });

  it("keeps held-profile responses local and allows dismissing the dialog by keyboard", () => {
    render(<InboxBoard holdLocked holdProfileHref="/app/profiles/held" received={many(1)} sent={[]} accepted={[]} history={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    const dialog = screen.getByRole("dialog", { name: "Your profile is on hold" });
    expect(screen.getByRole("link", { name: "Open profile" }).getAttribute("href")).toBe("/app/profiles/held");
    expect(respondInterest).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("locks interest replies for marriage-fixed profiles with clear copy", () => {
    render(
      <InboxBoard
        marriageLocked
        holdProfileHref="/app/profiles/married"
        received={many(1)}
        sent={[]}
        accepted={[]}
        history={[]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(screen.getByRole("dialog", { name: "Marriage fixed" })).toBeTruthy();
    expect(screen.getByText(/Interests are closed for this profile/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open profile" }).getAttribute("href")).toBe("/app/profiles/married");
    expect(respondInterest).not.toHaveBeenCalled();
  });

  it("shows a closed history status and decline reason without hover or a profile link", () => {
    render(<InboxBoard
      only="history"
      received={[]}
      sent={[]}
      accepted={[]}
      history={[{ ...note("closed"), status: "Declined", reason: "They declined: Not the right match" }]}
    />);
    expect(screen.getByText("Declined · today").classList.contains("sx-event")).toBe(true);
    expect(screen.getByText("They declined: Not the right match").classList.contains("inbox-reason")).toBe(true);
    expect(screen.queryByRole("link", { name: "Name closed" })).toBeNull();
  });

  it.each([
    ["Expired", "No reply within 50 days."],
    ["Deleted", "This interest was closed."],
    ["Declined", "You declined this interest."],
  ] as const)("keeps the %s History reason readable on the card", (status, reason) => {
    render(<InboxBoard only="history" received={[]} sent={[]} accepted={[]} history={[{ ...note(status), status, reason }]} />);
    expect(screen.getByText(status + " · today").classList.contains("sx-event")).toBe(true);
    expect(screen.getByText(reason).classList.contains("inbox-reason")).toBe(true);
  });

  it("does not render a held photo even if the card has photo URLs", () => {
    const { container } = render(<InboxBoard
      received={[]}
      sent={[{ ...note("private"), photoUrl: "/private.png", photoUrls: ["/private.png"], photoHidden: true }]}
      accepted={[]}
      history={[]}
    />);
    expect(screen.getByText("Profile photo is kept hidden")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });

  it("keeps the staff peek read-only with its original profile route", () => {
    render(<InboxBoard
      readOnly
      openFrom="desk"
      deskBaseHref="/desk/people?open=owner"
      received={[{ ...note("peer"), profileId: "peer" }]}
      sent={[]}
      accepted={[]}
      history={[]}
    />);
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(screen.getByRole("link", { name: "Name peer" }).getAttribute("href")).toBe(
      "/desk/people?open=owner&peek=profile&view=peer&tab=likes",
    );
  });
});
