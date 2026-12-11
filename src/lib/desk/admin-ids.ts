type Db = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, value: string) => PromiseLike<{ data: { id: string }[] | null; error?: { message?: string } | null }>;
    };
  };
};

/**
 * Staff queues hide admin-owned rows.
 * Returns null when the admin roster cannot be loaded — callers must fail closed
 * (empty/error UI) instead of listing unfiltered admin-owned profiles.
 */
export async function fetchAdminUserIds(db: Db): Promise<Set<string> | null> {
  try {
    const { data, error } = await db.from("app_users").select("id").eq("role", "admin");
    if (error || !data) {
      console.error("Desk role filter failed", error?.message ?? "no rows");
      return null;
    }
    return new Set(data.map((row) => row.id));
  } catch (error) {
    console.error("Desk role filter failed", error);
    return null;
  }
}

/** True when staff cannot safely filter admin-owned rows. */
export function staffAdminFilterFailed(adminIds: Set<string> | null, isAdmin: boolean): boolean {
  return !isAdmin && adminIds == null;
}

export function ownerIsAdmin(createdBy: unknown, adminIds: Set<string>): boolean {
  return adminIds.has(String(createdBy ?? ""));
}

/** Staff see the same profiles in analytics as in the member directory. Admin-owned profiles stay out. */
export function profilesStaffCanList<T extends { created_by?: string | null }>(
  rows: T[],
  adminIds: Set<string>,
  isAdmin: boolean,
): T[] {
  if (isAdmin) return rows;
  return rows.filter((row) => !ownerIsAdmin(row.created_by, adminIds));
}
