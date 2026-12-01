const SKIP = new Set([
  "id",
  "created_by",
  "created_at",
  "updated_at",
  "member_code",
  "status",
  "is_complete",
]);

const LABELS: Record<string, string> = {
  subject_full_name: "Name",
  about: "About",
  subject_mobile: "Mobile",
  current_city: "City",
  current_state: "State",
  occupation: "Work",
  qualification: "Education",
  intro_shown: "Introduction",
  hide_photo_until_accept: "Photo privacy",
};

function clip(value: unknown) {
  if (value == null || value === "") return "—";
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : String(value);
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
}

export function profileFieldChanges(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: { field: string; from: string; to: string }[] = [];
  for (const key of Object.keys(after)) {
    if (SKIP.has(key) || key.endsWith("_at")) continue;
    const from = before[key];
    const to = after[key];
    if (String(from ?? "") === String(to ?? "")) continue;
    changes.push({
      field: LABELS[key] ?? key.replace(/_/g, " "),
      from: clip(from),
      to: clip(to),
    });
  }
  return changes.slice(0, 12);
}
