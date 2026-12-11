import { describe, expect, it, vi } from "vitest";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));

import { revalidateInboxBadges } from "./revalidate-inbox-badges";

describe("revalidateInboxBadges", () => {
  it("busts layout chrome and Inbox surfaces", () => {
    revalidatePath.mockClear();
    revalidateInboxBadges();
    expect(revalidatePath.mock.calls).toEqual([
      ["/", "layout"],
      ["/app/alerts"],
      ["/app/chat"],
      ["/app/chat", "layout"],
      ["/app/interests"],
    ]);
  });
});
