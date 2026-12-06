import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE_SIZE = 80;
const PATH = "/desk/profiles";
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

type Boundary = { created_at: string; id: string };
type Cursor = Boundary & { direction: "after" | "before" };
type MediaRow = Boundary & {
  profile_id: string;
  kind: string;
  review_reason: string | null;
  profile: { subject_full_name: string | null; member_code: string | null; status: "active" | "on_hold" };
};

function readCursor(params: { [key: string]: string | string[] | undefined }): Cursor | null {
  const direction = params.before === undefined ? "after" : "before";
  if (params.before !== undefined && params.after !== undefined) return null;
  const value = params[direction];
  if (typeof value !== "string") return null;
  const [created_at, id, extra] = value.split(",");
  if (extra !== undefined || !UUID.test(id ?? "") || !TIMESTAMP.test(created_at) || !Number.isFinite(Date.parse(created_at))) {
    return null;
  }
  // Keep the database's timestamp precision for ordering rows within the same millisecond.
  return { direction, created_at, id };
}

function mediaPageHref(direction: Cursor["direction"], row: Boundary) {
  return `${PATH}?${new URLSearchParams({ status: "uploads", [direction]: `${row.created_at},${row.id}` })}`;
}

export async function loadMediaQueue(
  db: Pick<SupabaseClient, "from">,
  params: { [key: string]: string | string[] | undefined },
) {
  const cursor = readCursor(params);
  const backwards = cursor?.direction === "before";
  let query = db
    .from("media")
    .select("id, profile_id, kind, review_reason, created_at, profile:profiles!inner(subject_full_name, member_code, status)")
    .eq("status", "pending")
    .in("profile.status", ["active", "on_hold"]);

  if (cursor) {
    const op = backwards ? "lt" : "gt";
    query = query.or(`created_at.${op}.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.${op}.${cursor.id})`);
  }

  const { data, error } = await query
    .order("created_at", { ascending: !backwards })
    .order("id", { ascending: !backwards })
    .range(0, PAGE_SIZE);
  if (error || !data) return { loaded: false as const };

  // Fetch one extra eligible row to decide whether to offer another page.
  const hasMore = data.length > PAGE_SIZE;
  const rows = data.slice(0, PAGE_SIZE) as unknown as MediaRow[];
  if (backwards) rows.reverse();
  const first = rows[0];
  const last = rows.at(-1);
  return {
    loaded: true as const,
    rows,
    hasCursor: !!cursor,
    previous: first && (backwards ? hasMore : !!cursor) ? mediaPageHref("before", first) : null,
    next: last && (backwards || hasMore) ? mediaPageHref("after", last) : null,
  };
}
