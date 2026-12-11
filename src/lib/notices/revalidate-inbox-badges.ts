import { revalidatePath } from "next/cache";

/** Bust header / Inbox switcher counts after a notice or chat is read. */
export function revalidateInboxBadges() {
  revalidatePath("/", "layout");
  revalidatePath("/app/alerts");
  revalidatePath("/app/chat");
  revalidatePath("/app/chat", "layout");
  revalidatePath("/app/interests");
}
