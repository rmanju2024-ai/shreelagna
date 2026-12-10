// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MEMBER_SAFETY_BRIEF_COOLDOWN_MS,
  MEMBER_SAFETY_BRIEF_KEY,
  MEMBER_SAFETY_BRIEF_SESSION_KEY,
  writeSafetyBriefMemory,
} from "@/lib/safety/member-brief";
import { MemberSafetyBrief } from "./member-safety-brief";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth }),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.useRealTimers();
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  auth.getSession.mockResolvedValue({
    data: { session: { user: { last_sign_in_at: "2026-12-09T06:00:00Z" } } },
    error: null,
  });
});

describe("MemberSafetyBrief", () => {
  it("shows, then stays hidden after Got it until the 24h cooldown", async () => {
    const { unmount } = render(<MemberSafetyBrief />);
    expect(await screen.findByRole("region", { name: /safety/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Got it$/i }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
    expect(localStorage.getItem(MEMBER_SAFETY_BRIEF_KEY)).toMatch(/dismissedAt/);
    unmount();
    render(<MemberSafetyBrief />);
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
  });

  it("returns after 24 hours for ongoing awareness", async () => {
    const now = Date.now();
    localStorage.setItem(
      MEMBER_SAFETY_BRIEF_KEY,
      writeSafetyBriefMemory({
        dismissedAt: now - MEMBER_SAFETY_BRIEF_COOLDOWN_MS,
        lastShownAt: now - MEMBER_SAFETY_BRIEF_COOLDOWN_MS,
        lastSignInAt: "2026-12-09T06:00:00Z",
      }),
    );
    render(<MemberSafetyBrief />);
    expect(await screen.findByRole("region", { name: /safety/i })).toBeTruthy();
  });

  it("stays hidden after a fresh login inside cooldown", async () => {
    const now = Date.now();
    localStorage.setItem(
      MEMBER_SAFETY_BRIEF_KEY,
      writeSafetyBriefMemory({
        dismissedAt: now - 60_000,
        lastShownAt: now - 60_000,
        lastSignInAt: "2026-12-09T06:00:00Z",
      }),
    );
    auth.getSession.mockResolvedValue({
      data: { session: { user: { last_sign_in_at: "2026-12-09T10:00:00Z" } } },
      error: null,
    });
    render(<MemberSafetyBrief />);
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
  });

  it("does not reopen on a second mount in the same sign-in (multi-profile Home)", async () => {
    const first = render(<MemberSafetyBrief />);
    expect(await screen.findByRole("region", { name: /safety/i })).toBeTruthy();
    expect(sessionStorage.getItem(MEMBER_SAFETY_BRIEF_SESSION_KEY)).toBe("2026-12-09T06:00:00Z");
    first.unmount();
    render(<MemberSafetyBrief />);
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
  });
});

describe("MemberSafetyBrief layout cues", () => {
  it("keeps only a blinking Got it action", async () => {
    const { container } = render(<MemberSafetyBrief />);
    await screen.findByRole("region", { name: /safety/i });
    expect(screen.getByRole("button", { name: /^Got it$/i }).className).toMatch(/is-blink/);
    expect(screen.queryByRole("link", { name: /Safety centre/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Dismiss/i })).toBeNull();
    expect(container.querySelector(".safety-brief-col.is-do")).toBeTruthy();
    expect(container.querySelector(".safety-brief-col.is-dont")).toBeTruthy();
  });
});

