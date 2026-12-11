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
      title: "Profile in staff review",
      body: "You can still read earlier chats. New messages send again after staff mark this profile live — same as sending a new interest.",
    };
  }
  if (status === "on_hold") {
    return {
      kind: "hold",
      title: "Profile on hold",
      body: "You can still read earlier chats. Sending opens again after staff review.",
    };
  }
  return null;
}
