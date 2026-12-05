import { errorHaystack } from "@/lib/profile/db-errors";

/** Only omit the staff filter on databases that predate the column. */
export function isLegacyMemberBlocks(error: Parameters<typeof errorHaystack>[0]) {
  const message = errorHaystack(error);
  return Boolean(error && message.includes("by_staff") && (
    error.code === "42703" || error.code === "PGRST204" ||
    message.includes("does not exist") || message.includes("could not find")
  ));
}
