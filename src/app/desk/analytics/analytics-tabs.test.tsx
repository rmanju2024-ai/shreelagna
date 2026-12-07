// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const usePathname = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => usePathname(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AnalyticsTabs", () => {
  it("happy: marks Overview on the analytics home path", async () => {
    usePathname.mockReturnValue("/desk/analytics");
    const { AnalyticsTabs } = await import("./analytics-tabs");
    render(<AnalyticsTabs />);
    expect(screen.getByText("Overview").closest("[aria-current='page']")).toBeTruthy();
  });

  it("unhappy: null pathname does not crash Insights chrome", async () => {
    usePathname.mockReturnValue(null);
    const { AnalyticsTabs } = await import("./analytics-tabs");
    expect(() => render(<AnalyticsTabs />)).not.toThrow();
    expect(screen.getByRole("navigation", { name: /analytics/i })).toBeTruthy();
  });
});
