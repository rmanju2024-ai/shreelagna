// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { respondInterest } from "@/app/app/match/actions";
import { InboxBoard } from "./inbox-board";

const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

vi.mock("@/app/app/match/actions", () => ({
  respondInterest: vi.fn(),
}));

afterEach(cleanup);

beforeEach(() => {
  vi.mocked(respondInterest).mockReset();
  push.mockClear();
  replace.mockClear();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  Object.defineProperty(HTMLElement.prototype, "scrollBy", {
    configurable: true,
    value: vi.fn(),
  });
});

describe("Likes sections", () => {
  const note = (id: string) => ({ id, name: `Name ${id}`, when: "today", href: `/browse/${id}` });
  const many = (count: number) => Array.from({ length: count }, (_, i) => note(`n${i}`));

  it("opens Interests with Discover-like tabs for every section", () => {
    render(<InboxBoard received={[]} sent={many(1)} accepted={[]} history={[]} viewed={many(1)} visited={many(1)} />);
    for (const label of ["Received", "Sent", "Accepted", "History", "Who viewed you", "You viewed"]) {
      expect(screen.getByRole("tab", { name: new RegExp(label, "i") })).toBeTruthy();
    }
    // Interest lane wins when it has data; Sent is first filled interest tab.
    expect(screen.getByRole("tab", { name: /sent/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: /name n0/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show more interest categories" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show previous interest categories" })).toBeTruthy();
  });

  it("opens on a notice tab first when received, sent, and accepted are empty", () => {
    render(<InboxBoard received={[]} sent={[]} accepted={[]} history={[]} visited={many(2)} viewed={[]} />);
    expect(screen.getByRole("tab", { name: /you viewed/i }).getAttribute("aria-selected")).toBe("true");
  });

  it("switches tabs on the Interests home page without leaving the board", () => {
    render(<InboxBoard received={many(2)} sent={many(1)} accepted={[]} history={[]} />);
    expect(screen.getByRole("tab", { name: /received/i }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /sent/i }));
    expect(screen.getByRole("tab", { name: /sent/i }).getAttribute("aria-selected")).toBe("true");
    expect(replace).toHaveBeenCalledWith("/app/interests?s=sent", { scroll: false });
  });

  it("lists the selected section as a vertical results list", () => {
    render(<InboxBoard only="sent" received={many(2)} sent={many(7)} accepted={[]} history={[]} viewed={[]} visited={[]} />);
    expect(screen.getAllByRole("link", { name: /name n\d/i })).toHaveLength(7);
    expect(screen.getByRole("tab", { name: /sent/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByText("Name n0").length).toBeGreaterThan(0);
  });

  it("shows expiry in the card box without needing hover", () => {
    render(
      <InboxBoard
        only="received"
        received={[
          {
            ...note("jay"),
            when: "11 Dec 2026 · 4:00 pm IST",
            reason: "Expires in 50 days if there is no reply.",
          },
        ]}
        sent={[]}
        accepted={[]}
        history={[]}
      />,
    );
    const tip = screen.getByText(/Expires in 50 days if there is no reply/i);
    expect(tip.classList.contains("sx-interest-tip")).toBe(true);
    expect(tip.closest(".inbox-event-box")).toBeTruthy();
    expect(screen.getByText(/11 Dec 2026 · 4:00 pm IST/i).closest(".inbox-event-box")).toBeTruthy();
  });

  it("keeps Accepted cards free of repeated status copy", () => {
    render(
      <InboxBoard
        only="accepted"
        received={[]}
        sent={[]}
        accepted={[{ ...note("match"), status: "Accepted", whenLabel: "Accepted", when: "30 Nov 2026 · 6:28 pm IST" }]}
        history={[]}
      />,
    );
    expect(screen.getByRole("tab", { name: /accepted/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/Mutual interest — you may continue the conversation in Chats/i)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Accepted" })).toBeNull();
    expect(screen.getByText(/30 Nov 2026 · 6:28 pm IST/i).classList.contains("sx-event")).toBe(true);
    expect(document.querySelector(".sx-badge")).toBeNull();
  });

  it("shows a premium empty state with section guidance", () => {
    render(<InboxBoard only="accepted" received={[]} sent={[]} accepted={[]} history={[]} viewed={[]} visited={[]} />);
    expect(screen.getByRole("status").textContent).toMatch(/No matches accepted yet/i);
    expect(screen.getByText(/both families accept/i)).toBeTruthy();
    expect(screen.getByText(/Mutual interest — you may continue the conversation in Chats/i)).toBeTruthy();
  });

  it("keeps the person name in the card body", () => {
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

  it("lets members answer interest from a profile that is still in staff review", () => {
    render(<InboxBoard only="received" received={[{ ...note("review"), profileInReview: false }]}
      sent={[]} accepted={[]} history={[]} />);
    expect(screen.getByRole("button", { name: "Accept" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
    expect(screen.queryByText("You can respond once this profile is live again.")).toBeNull();
  });

  it("submits a decline with Received return context and prevents a repeat while pending", async () => {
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
    ["Deleted", "This interest was closed."],
    ["Declined", "You declined this interest."],
  ] as const)("keeps the %s History reason readable on the card", (status, reason) => {
    render(<InboxBoard only="history" received={[]} sent={[]} accepted={[]} history={[{ ...note(status), status, reason }]} />);
    expect(screen.getByText(status + " · today").classList.contains("sx-event")).toBe(true);
    expect(screen.getByText(reason).classList.contains("inbox-reason")).toBe(true);
  });

  it("keeps expired interests open in Sent with a resend cue", () => {
    render(
      <InboxBoard
        only="sent"
        received={[]}
        sent={[{
          ...note("tanvi"),
          status: "Expired",
          when: "29 Nov 2026 · 5:35 pm IST",
          reason: "No reply within 50 days. You can send interest again.",
          href: "/browse/tanvi",
        }]}
        accepted={[]}
        history={[]}
      />,
    );
    expect(screen.getByText(/Expired · 29 Nov 2026/i).classList.contains("is-expired")).toBe(true);
    expect(screen.getByText(/send interest again/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /name tanvi/i })).toBeTruthy();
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
