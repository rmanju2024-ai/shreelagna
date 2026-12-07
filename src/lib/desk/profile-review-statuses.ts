/** Shared desk review status list — keep out of client modules so Server Components can import safely. */

export const PROFILE_REVIEW_STATUSES = [
  { id: "pending_review", label: "In review" },
  { id: "uploads", label: "Uploads" },
  { id: "draft", label: "Draft" },
  { id: "on_hold", label: "On hold" },
  { id: "active", label: "Live" },
  { id: "hidden", label: "Hidden" },
  { id: "married", label: "Marriage fixed" },
  { id: "banned", label: "Closed" },
] as const;

export type DeskProfileRow = {
  id: string;
  member_code?: string | null;
  subject_full_name?: string | null;
  status?: string | null;
  is_complete?: boolean | null;
  profile_type?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  updated_at: string;
  about?: string | null;
  trust_tier?: string | null;
  trust_review_note?: string | null;
  current_city?: string | null;
  current_state?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
};

export function sanitizeDeskProfileRow(row: DeskProfileRow): DeskProfileRow {
  return {
    ...row,
    about: typeof row.about === "string" ? row.about : null,
    trust_review_note: typeof row.trust_review_note === "string" ? row.trust_review_note : null,
    updated_at: String(row.updated_at ?? ""),
  };
}
