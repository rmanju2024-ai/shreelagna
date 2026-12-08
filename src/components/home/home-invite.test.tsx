// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuestHomeInvite, HomeInviteFallback, HomeMemberFallback } from "./home-invite";

vi.mock("@/app/login/google-button", () => ({
  GoogleSignIn: ({ label }: { label: string }) => <a href="/auth/google">{label}</a>,
}));
vi.mock("@/components/proposal-scene", () => ({ ProposalScene: () => null }));

afterEach(cleanup);

describe("Home invite loading", () => {
  it("keeps the guest CTA usable instead of a Loading your place line", () => {
    render(<HomeInviteFallback />);
    expect(screen.getByRole("heading", { name: /Find a marriage match/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Continue with Google/i })).toBeTruthy();
    expect(screen.queryByText(/Loading your place/i)).toBeNull();
  });

  it("shows a clear signed-in opening state while profiles load", () => {
    render(<HomeMemberFallback />);
    expect(screen.getByRole("status").textContent).toMatch(/Opening your home/i);
    expect(screen.getByText(/Loading your profiles/i)).toBeTruthy();
  });

  it("shares the same guest hero for the ready invite", () => {
    render(<GuestHomeInvite />);
    expect(screen.getByRole("link", { name: /Quick search/i })).toBeTruthy();
  });
});
