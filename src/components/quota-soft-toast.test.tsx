// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { emitQuotaSoft, QuotaSoftHost } from "./quota-soft-toast";

afterEach(cleanup);

describe("plan status popup", () => {
  it("does not open over the homepage", () => {
    render(<QuotaSoftHost />);
    emitQuotaSoft({
      kind: "status",
      title: "Welcome gift",
      who: "Jayesh",
      body: "Welcome gift · Jayesh · Expires 4 Dec 2026",
      points: ["Expires 4 Dec 2026", "3 of 20 profiles used", "5 new profiles a day"],
      holdMs: 1000,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
