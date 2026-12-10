import { describe, expect, it, vi } from "vitest";
import {
  INTEREST_VIEW_HISTORY_MAX,
  archiveCounterpart,
  archiveInterestScope,
  collectInterestBatches,
  collectInterestRows,
  interestPhotoAlbums,
  interestPhotoVisibility,
  newestInterestFirst,
} from "./interest-data";
import { interestFeedback, interestResponseHref } from "./interest-feedback";

describe("member Interests data", () => {
  it("keeps You viewed / Who viewed history above a single Smart Picks page", () => {
    expect(INTEREST_VIEW_HISTORY_MAX).toBeGreaterThanOrEqual(120);
  });

  it("collects later database pages and keeps a partial result visible when a later page fails", async () => {
    const data = Array.from({ length: 1_003 }, (_, i) => i);
    const read = vi.fn(async (from: number, to: number) => ({ data: data.slice(from, to + 1), error: null }));
    expect(await collectInterestRows(read)).toEqual({ data, error: null });
    expect(read).toHaveBeenLastCalledWith(1_000, 1_199);

    const error = { message: "temporary" };
    const partial = await collectInterestRows(async (from) => from === 2 ? { data: null, error } : { data: [1, 2], error: null }, 2);
    expect(partial).toEqual({ data: [1, 2], error });
  });

  it("stops after the requested max", async () => {
    const reads: number[] = [];
    const result = await collectInterestRows(async (from, to) => {
      reads.push(to - from + 1);
      return { data: Array.from({ length: to - from + 1 }, (_, i) => from + i), error: null };
    }, 50, 80);
    expect(result).toEqual({ data: Array.from({ length: 80 }, (_, i) => i), error: null });
    expect(reads[0]).toBe(50);
    expect(reads.at(-1)).toBeLessThanOrEqual(50);
  });

  it("batches counterpart lookups without dropping ids", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `profile-${i}`);
    const read = vi.fn(async (batch: string[]) => ({ data: batch, error: null }));
    expect(await collectInterestBatches(ids, read)).toEqual({ data: ids, error: null });
    expect(read.mock.calls.map(([batch]) => batch.length)).toEqual([50, 50, 20]);
  });

  it("keeps an archived interest in the selected profile, with the right counterpart in either direction", () => {
    const row = {
      from_user_id: "member", from_profile_id: "chosen", from_name: "Mine",
      to_user_id: "other-member", to_profile_id: "peer", to_name: "Theirs",
    };
    expect(archiveInterestScope("member", "chosen")).toBe(
      "and(from_user_id.eq.member,from_profile_id.eq.chosen),and(to_user_id.eq.member,to_profile_id.eq.chosen)",
    );
    expect(archiveCounterpart(row, "member", "chosen")).toEqual({ id: "peer", name: "Theirs" });
    expect(archiveCounterpart(row, "member", "sibling")).toBeNull();
    expect(archiveCounterpart(row, "other-member", "peer")).toEqual({ id: "chosen", name: "Mine" });
  });

  it("orders accepted and closed entries by their event time across directions", () => {
    const older = { id: "old", at: "2026-12-03T00:00:00Z" };
    const middle = { id: "middle", at: "2026-12-04T00:00:00Z" };
    const newer = { id: "new", at: "2026-12-05T05:30:00+05:30" };
    expect([older, newer, middle].sort(newestInterestFirst)).toEqual([newer, middle, older]);
  });

  it("gates photos on a listed profile and known settings, including an accepted counterpart", () => {
    const active = { status: "active", hide_photo_until_accept: true };
    expect(interestPhotoVisibility(active, false)).toEqual({ visible: false, held: true });
    expect(interestPhotoVisibility(active, true)).toEqual({ visible: true, held: false });
    expect(interestPhotoVisibility({ ...active, hide_photo_until_accept: false }, false).visible).toBe(true);
    expect(interestPhotoVisibility({ status: "active" }, true)).toEqual({ visible: false, held: true });
    expect(interestPhotoVisibility({ ...active, status: "hidden" }, true)).toEqual({ visible: false, held: false });
    expect(interestPhotoVisibility(undefined, false).visible).toBe(false);
  });

  it("keeps a late primary photo first in the two-photo album", () => {
    const photos = ["one", "two", "three", "  one", "four"].map((storage_path, index) => ({
      profile_id: "a", storage_path, is_primary: index === 4,
    }));
    expect(interestPhotoAlbums(photos).get("a")).toEqual(["four", "one"]);
  });
});

describe("interest response feedback", () => {
  it("returns to the selected Received section and renders known outcomes only", () => {
    expect(interestResponseHref("received", { result: "declined" })).toBe("/app/interests/all?result=declined&s=received");
    expect(interestResponseHref("board", { error: "sql" })).toBe("/app/interests?error=sql");
    expect(interestResponseHref("/outside", { hold: "1" })).toBe("/app/interests?hold=1");
    expect(interestFeedback({ error: "incomplete" })).toMatchObject({ warn: true, profileLink: true });
    expect(interestFeedback({ result: "declined" })).toMatchObject({ message: "Interest declined.", warn: false });
    expect(interestFeedback({ error: "constructor" })).toBeNull();
    expect(interestFeedback({ error: ["sql", "incomplete"] })).toBeNull();
  });
});
