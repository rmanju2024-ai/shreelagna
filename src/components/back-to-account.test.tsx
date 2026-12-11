// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BackToAccount, BackToMyProfile } from "./back-to-account";

const replace = vi.fn();
const back = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back, replace }),
}));

afterEach(() => {
  cleanup();
  replace.mockClear();
  back.mockClear();
});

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

  it("happy: profile Close leaves straight to the house view, not prior edit tabs", () => {
    vi.stubGlobal("window", {
      history: { length: 8 },
      location: { pathname: "/app/profiles/abc", search: "?edit=1&section=about" },
      setTimeout: () => 0,
    });
    render(<BackToMyProfile href="/app/profiles/abc" />);
    fireEvent.click(screen.getByRole("link", { name: /^Close$/ }));
    expect(back).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/app/profiles/abc", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("happy: Account Close still prefers history.back when possible", () => {
    vi.stubGlobal("window", {
      history: { length: 4 },
      location: { pathname: "/app/account/safety", search: "" },
      setTimeout: () => 0,
    });
    render(<BackToAccount />);
    fireEvent.click(screen.getByRole("link", { name: /^Close$/ }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
