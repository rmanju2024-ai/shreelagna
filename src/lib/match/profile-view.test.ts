import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

describe("upsertProfileView", () => {
  beforeEach(() => {
    mocks.revalidatePath.mockReset();
  });

  it("upserts the view for a viewer→viewed pair", async () => {
    const { upsertProfileView } = await import("./profile-view");
    const upsert = vi.fn(async () => ({ error: null }));
    const db = {
      from: vi.fn(() => ({ upsert })),
    };
    const result = await upsertProfileView(db as never, "viewer-1", "viewed-1", "2026-12-10T12:00:00.000Z");
    expect(result).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      {
        viewer_profile_id: "viewer-1",
        viewed_profile_id: "viewed-1",
        viewed_at: "2026-12-10T12:00:00.000Z",
      },
      { onConflict: "viewer_profile_id,viewed_profile_id" },
    );
  });

  it("falls back to insert when upsert fails", async () => {
    const { upsertProfileView } = await import("./profile-view");
    const insert = vi.fn(async () => ({ error: null }));
    const upsert = vi.fn(async () => ({ error: { message: "no update policy" } }));
    const db = {
      from: vi.fn(() => ({ upsert, insert })),
    };
    const result = await upsertProfileView(db as never, "viewer-1", "viewed-2");
    expect(result).toEqual({ ok: true });
    expect(insert).toHaveBeenCalled();
  });

  it("skips self-views", async () => {
    const { upsertProfileView } = await import("./profile-view");
    const from = vi.fn();
    const result = await upsertProfileView({ from } as never, "same", "same");
    expect(result.ok).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });

  it("marks Interests You viewed for a fresh read after a Discover open", async () => {
    const { revalidateInterestViews } = await import("./profile-view");
    revalidateInterestViews();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/interests");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/interests/all");
  });
});
