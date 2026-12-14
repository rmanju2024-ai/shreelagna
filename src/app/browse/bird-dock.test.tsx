// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markPeekRead } from "@/app/app/match/actions";
import { sendInterest } from "@/app/app/profiles/actions";
import { rememberPeerThread } from "@/lib/match/peer-live";
import { BirdDock } from "./bird-dock";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/app/app/profiles/actions", () => ({
  cancelInterest: vi.fn(),
  sendInterest: vi.fn(),
}));
vi.mock("@/app/app/match/actions", () => ({
  markPeekRead: vi.fn(async () => ({ ok: true })),
  respondInterest: vi.fn(async () => ({})),
  sendPeekChat: vi.fn(async () => ({})),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => ({
      on() {
        return this;
      },
      subscribe() {
        return "subscribed";
      },
    }),
    removeChannel: vi.fn(),
  }),
}));

const sendInterestMock = vi.mocked(sendInterest);

const props = {
  profileId: "them",
  interestId: "i1",
  thread: "accepted" as const,
  canSend: false,
  needPlan: false,
  needQuota: false,
  quotaLeft: null,
  finishHref: "/app",
  inline: true,
  chat: {
    myProfileId: "me",
    threadId: "t1",
    notes: [] as { id: string; sender_profile_id: string; body: string; created_at: string }[],
    live: true,
    name: "Jayesh",
    photo: null,
    seen: "tap to chat",
  },
};

describe("BirdDock chat chrome", () => {
  beforeEach(() => {
    vi.mocked(markPeekRead).mockClear();
    refresh.mockReset();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
  });
  afterEach(cleanup);

  it("opens chat maximized and closes with the close button only", async () => {
    render(<BirdDock {...props} />);
    expect(screen.queryByLabelText("Chat")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /open chat/i }));
    const panel = screen.getByLabelText("Chat");
    expect(panel).toBeTruthy();
    expect(panel.className).toContain("is-max");
    expect(screen.queryByRole("button", { name: /maximize/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /restore/i })).toBeNull();
    await waitFor(() => expect(markPeekRead).toHaveBeenCalled());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: /^close$/i }));
    expect(screen.queryByLabelText("Chat")).toBeNull();
    expect(screen.getByRole("button", { name: /open chat/i })).toBeTruthy();
  });

  it("does not keep a red unread badge for messages that are already read", () => {
    render(
      <BirdDock
        {...props}
        chat={{
          ...props.chat!,
          notes: [
            {
              id: "m1",
              sender_profile_id: "them",
              body: "Hello",
              created_at: "2026-12-11T10:00:00Z",
              read_at: "2026-12-11T10:05:00Z",
            },
          ],
        }}
      />,
    );
    const chatBtn = screen.getByRole("button", { name: /open chat/i });
    expect(chatBtn.className).not.toContain("has-mail");
    expect(chatBtn.querySelector("i")).toBeNull();
  });

  it("keeps chat open if the opening tap also hits the scrim", () => {
    render(<BirdDock {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /open chat/i }));
    fireEvent.click(screen.getByRole("button", { name: /dismiss chat backdrop/i }));
    expect(screen.getByLabelText("Chat")).toBeTruthy();
  });
});

describe("BirdDock send request", () => {
  beforeEach(() => {
    sendInterestMock.mockReset();
    refresh.mockReset();
    rememberPeerThread("them", "none");
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
  });
  afterEach(cleanup);

  it("sends interest from the premium request CTA", async () => {
    sendInterestMock.mockResolvedValue({ ok: true });
    render(
      <BirdDock
        {...props}
        thread="none"
        canSend
        interestId={null}
        chat={undefined}
      />,
    );
    expect(screen.getByText(/a careful request to their family/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /send request/i }));
    await waitFor(() => expect(sendInterestMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: /request sent/i })).toBeTruthy());
    expect(screen.getByRole("status").textContent).toMatch(/their family will see it/i);
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps Request sent after close/reopen when server props are still stale", async () => {
    sendInterestMock.mockResolvedValue({ ok: true });
    const { unmount } = render(
      <BirdDock
        {...props}
        thread="none"
        canSend
        interestId={null}
        chat={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /send request/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /request sent/i })).toBeTruthy());
    unmount();
    render(
      <BirdDock
        {...props}
        thread="none"
        canSend
        interestId={null}
        chat={undefined}
      />,
    );
    expect(screen.getByRole("button", { name: /request sent/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /send request/i })).toBeNull();
  });

  it("shows an error and keeps the CTA ready when send fails", async () => {
    sendInterestMock.mockResolvedValue({ ok: false, error: "could_not_send" });
    render(
      <BirdDock
        {...props}
        thread="none"
        canSend
        interestId={null}
        chat={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /send request/i }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/could not be sent/i));
    expect(screen.getByRole("button", { name: /send request/i })).toBeTruthy();
  });

  it("does not show Connected from another house profile's remembered thread", () => {
    rememberPeerThread("them", "accepted", "older-sibling");
    render(
      <BirdDock
        {...props}
        thread="none"
        canSend
        interestId={null}
        chat={{ ...props.chat, myProfileId: "smart" }}
      />,
    );
    expect(screen.getByRole("button", { name: /send request/i })).toBeTruthy();
    expect(screen.queryByText(/^Connected$/i)).toBeNull();
  });

  it("routes incomplete profiles to finish instead of a dead button", () => {
    render(
      <BirdDock
        {...props}
        thread="none"
        canSend={false}
        needMobile
        holdTip="Verify your mobile number first."
        finishHref="/app/profiles/me"
        interestId={null}
        chat={undefined}
      />,
    );
    const gate = screen.getByRole("link", { name: /verify mobile/i });
    expect(gate.getAttribute("href")).toBe("/app/profiles/me");
  });
});
