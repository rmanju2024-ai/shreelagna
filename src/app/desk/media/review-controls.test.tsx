// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MediaReviewControls, MediaReviewForm } from "./review-controls";

const review = vi.hoisted(() => vi.fn());
vi.mock("@/app/desk/media/actions", () => ({ reviewMediaItem: review }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("disables competing submissions and retains feedback when the reviewed card is removed", async () => {
  let reply!: (result: { message: string }) => void;
  review.mockReturnValue(new Promise((resolve) => { reply = resolve; }));
  const { rerender } = render(
    <MediaReviewControls>
      <MediaReviewForm id="photo" kind="photo" />
      <MediaReviewForm id="video" kind="video" />
    </MediaReviewControls>,
  );
  expect(screen.getAllByRole("button", { name: "Keep on hold" })).toHaveLength(1);
  fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "duplicate" } });
  await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: "Reject" })[0]); });
  expect(screen.getByRole("status").textContent).toBe("Saving media review…");
  expect(screen.getAllByRole<HTMLButtonElement>("button").every((button) => button.disabled)).toBe(true);
  const data = review.mock.calls[0][1] as FormData;
  expect(Object.fromEntries(data)).toEqual({ id: "photo", decision: "rejected", reason: "duplicate" });

  rerender(<MediaReviewControls>None waiting.</MediaReviewControls>);
  await act(async () => { reply({ message: "Media rejected." }); });
  expect(screen.getByRole("status").textContent).toBe("Media rejected.");
}, 15_000);
