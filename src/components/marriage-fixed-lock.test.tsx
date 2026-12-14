// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ListingLockPanel, MarriageFixedLock } from "./marriage-fixed-lock";

afterEach(cleanup);

describe("ListingLockPanel", () => {
  it("sends Closed profiles to Help & support", () => {
    render(<ListingLockPanel kind="closed" surface="interests" />);
    expect(screen.getByRole("heading", { name: "Closed" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Help & support/i }).getAttribute("href")).toBe("/app/help?tab=help");
    expect(screen.getByRole("link", { name: /Back to Home/i }).getAttribute("href")).toBe("/app");
    expect(screen.queryByRole("link", { name: /^Account$/ })).toBeNull();
  });

  it("keeps Marriage fixed on Account instead of Help", () => {
    render(<ListingLockPanel kind="married" surface="inbox" />);
    expect(screen.getByRole("heading", { name: "Marriage fixed" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Account$/ }).getAttribute("href")).toBe("/app/account");
    expect(screen.queryByRole("link", { name: /Help & support/i })).toBeNull();
  });

  it("maps a banned status through the deprecated MarriageFixedLock wrapper", () => {
    render(<MarriageFixedLock surface="safety" status="banned" />);
    expect(screen.getByRole("heading", { name: "Closed" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Help & support/i }).getAttribute("href")).toBe("/app/help?tab=help");
  });
});
