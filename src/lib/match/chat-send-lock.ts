/** Owner outbound chat lock while the working profile is not Live. */

export type OwnerChatSendLock = {
  kind: "review" | "hold";
  title: string;
  body: string;
};

export function ownerChatSendLock(status: string | null | undefined): OwnerChatSendLock | null {
  if (status === "pending_review") {
    return {
      kind: "review",
      title: "Under review",
      body: "Sending opens when live.",
    };
  }
  if (status === "on_hold") {
    return {
      kind: "hold",
      title: "On hold",
      body: "Sending opens after review.",
    };
  }
  return null;
}
