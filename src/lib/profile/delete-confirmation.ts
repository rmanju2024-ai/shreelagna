export const DELETE_PROFILE_WORD = "DELETE";

export function hasDeleteConfirmation(value: unknown) {
  return typeof value === "string" && value.trim().toUpperCase() === DELETE_PROFILE_WORD;
}

export function homeAfterDeleteHref(switchedTo?: string | null) {
  const params = new URLSearchParams({ deleted: "1" });
  const name = switchedTo?.trim();
  if (name) params.set("using", name);
  return `/?${params.toString()}`;
}
