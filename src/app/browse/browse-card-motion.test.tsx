// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BrowseCard, BROWSE_PHOTO_ROTATE_MS } from "./browse-card";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps off-screen profiles on the current photo and rotates visible profiles", () => {
  vi.useFakeTimers();
  const listener: { notify?: (entries: { isIntersecting: boolean }[]) => void } = {};
  vi.stubGlobal("IntersectionObserver", class {
    constructor(notify: (entries: { isIntersecting: boolean }[]) => void) { listener.notify = notify; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const { container } = render(<ul><BrowseCard note={{
    id: "p", href: "/browse/p", name: "Profile", photoUrls: ["/cover.jpg", "/second.jpg"],
  }} /></ul>);
  const photo = () => container.querySelector("img")?.getAttribute("src");
  act(() => { vi.advanceTimersByTime(BROWSE_PHOTO_ROTATE_MS); });
  expect(photo()).toBe("/cover.jpg");
  act(() => { listener.notify?.([{ isIntersecting: true }]); });
  act(() => { vi.advanceTimersByTime(BROWSE_PHOTO_ROTATE_MS); });
  expect(photo()).toBe("/second.jpg");
  act(() => { listener.notify?.([{ isIntersecting: false }]); });
  act(() => { vi.advanceTimersByTime(BROWSE_PHOTO_ROTATE_MS); });
  expect(photo()).toBe("/second.jpg");
});
