// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BackToAccount, BackToMyProfile } from "./back-to-account";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), replace: vi.fn() }),
}));

afterEach(cleanup);

describe("Account and profile Close controls", () => {
  it("labels the Account hub exit as Close", () => {
    const { container } = render(<BackToAccount />);
    const link = screen.getByRole("link", { name: /^Close$/ });
    expect(link.getAttribute("href")).toBe("/app/account");
    expect(screen.getByLabelText("Close")).toBeTruthy();
    expect(container.querySelector(".back-to-account")).toBeTruthy();
  });

  it("labels the amend-profile exit as Close", () => {
    render(<BackToMyProfile href="/app/profiles/abc" />);
    expect(screen.getByRole("link", { name: /^Close$/ }).getAttribute("href")).toBe("/app/profiles/abc");
  });
});
