// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MEMBER_SAFETY_BRIEF_KEY } from "@/lib/safety/member-brief";
import { MemberSafetyBrief } from "./member-safety-brief";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  localStorage.clear();
});

describe("MemberSafetyBrief", () => {
  it("shows once, then stays dismissed after Got it", async () => {
    const { unmount } = render(<MemberSafetyBrief />);
    expect(await screen.findByRole("region", { name: /safety/i })).toBeTruthy();
    expect(screen.getByText(/Quick do/i)).toBeTruthy();
    expect(screen.getByText(/Don’t share mobile/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Safety centre/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /dismiss safety tips/i }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
    expect(localStorage.getItem(MEMBER_SAFETY_BRIEF_KEY)).toBe("1");
    unmount();
    render(<MemberSafetyBrief />);
    await waitFor(() => expect(screen.queryByRole("region", { name: /safety/i })).toBeNull());
  });
});

describe("MemberSafetyBrief layout cues", () => {
  it("keeps Got it in the footer actions, not the header", async () => {
    const { container } = render(<MemberSafetyBrief />);
    await screen.findByRole("region", { name: /safety/i });
    expect(container.querySelector(".safety-brief-head .safety-brief-dismiss")).toBeNull();
    expect(container.querySelector(".safety-brief-actions .safety-brief-dismiss")).toBeTruthy();
    expect(container.querySelector(".safety-brief-col.is-do")).toBeTruthy();
    expect(container.querySelector(".safety-brief-col.is-dont")).toBeTruthy();
  });
});
