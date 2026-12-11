import { describe, expect, it, vi } from "vitest";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));

import { revalidateBrowsePeer } from "./revalidate-browse-peer";

describe("revalidateBrowsePeer", () => {
  it("busts Discover list, layout, and each peer profile path", () => {
    revalidatePath.mockClear();
    revalidateBrowsePeer("peer-a", "peer-a", "peer-b", null, " ");
    expect(revalidatePath.mock.calls).toEqual([
      ["/browse"],
      ["/browse", "layout"],
      ["/browse/peer-a"],
      ["/browse/peer-b"],
    ]);
  });
});
