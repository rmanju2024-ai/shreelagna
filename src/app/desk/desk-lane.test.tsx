// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const usePathname = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => usePathname(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DeskLane", () => {
  it("happy: marks the active queue tab", async () => {
    usePathname.mockReturnValue("/desk/profiles");
    const { DeskLane } = await import("./desk-lane");
    render(<DeskLane kind="queue" />);
    expect(screen.getByText("Review").closest("[aria-current='page']")).toBeTruthy();
    expect(screen.getByRole("link", { name: /started/i })).toBeTruthy();
  });

  it("unhappy: null pathname does not crash the queue chrome", async () => {
    usePathname.mockReturnValue(null);
    const { DeskLane } = await import("./desk-lane");
    expect(() => render(<DeskLane kind="queue" />)).not.toThrow();
    expect(screen.getByRole("navigation", { name: /profile queues/i })).toBeTruthy();
  });

  it("shows Paid and Renew under cover queues", async () => {
    usePathname.mockReturnValue("/desk/covers");
    const { DeskLane } = await import("./desk-lane");
    render(<DeskLane kind="covers" />);
    expect(screen.getByText("Paid").closest("[aria-current='page']")).toBeTruthy();
    expect(screen.getByRole("link", { name: /renew/i }).getAttribute("href")).toBe("/desk/ending");
  });
});
