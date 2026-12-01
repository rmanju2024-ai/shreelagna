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
  surname: "Surname",
  about: "About",
  subject_mobile: "Mobile",
  current_city: "City",
  current_state: "State",
  native_city: "Native city",
  native_state: "Native state",
  occupation: "Work",
  qualification: "Education",
  intro_shown: "Introduction",
  hide_photo_until_accept: "Photo privacy",
  family_type: "Family type",
  family_status: "Family living standard",
  family_location: "Where the family lives",
  brothers_count: "Brothers",
  sisters_count: "Sisters",
  brothers_married_count: "Married brothers",
  sisters_married_count: "Married sisters",
  father_name: "Father's name",
  mother_name: "Mother's name",
  father_occupation: "Father's work",
  mother_occupation: "Mother's work",
  marital_status: "Marital status",
  date_of_birth: "Date of birth",
  birth_city: "City of birth",
  birth_time: "Time of birth",
  height_cm: "Height",
  diet: "Diet",
  gotra: "Gothra",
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
