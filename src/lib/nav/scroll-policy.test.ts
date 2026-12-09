import { describe, expect, it } from "vitest";
import { isBrowseProfilePath, shouldScrollNavToTop } from "./scroll-policy";

describe("isBrowseProfilePath", () => {
  it("detects profile peeks and excludes Discover sections", () => {
    expect(isBrowseProfilePath("/browse/abc-123")).toBe(true);
    expect(isBrowseProfilePath("/browse/results")).toBe(false);
    expect(isBrowseProfilePath("/browse/filter")).toBe(false);
    expect(isBrowseProfilePath("/browse")).toBe(false);
  });
});

describe("shouldScrollNavToTop", () => {
  it("keeps Discover scroll when opening or closing a profile peek", () => {
    expect(shouldScrollNavToTop("/browse", "/browse/p1")).toBe(false);
    expect(shouldScrollNavToTop("/browse/results", "/browse/p1")).toBe(false);
    expect(shouldScrollNavToTop("/browse/p1", "/browse/results")).toBe(false);
    expect(shouldScrollNavToTop("/browse/p1", "/browse")).toBe(false);
    expect(shouldScrollNavToTop("/browse/p1", "/browse/p2")).toBe(false);
  });

  it("still resets scroll for normal page changes", () => {
    expect(shouldScrollNavToTop("/", "/browse")).toBe(true);
    expect(shouldScrollNavToTop("/browse", "/app/account")).toBe(true);
    expect(shouldScrollNavToTop("/browse/p1", "/app/chat")).toBe(true);
    expect(shouldScrollNavToTop("/browse", "/browse/results")).toBe(true);
  });
});
