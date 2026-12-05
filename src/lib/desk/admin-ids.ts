type Db = {
  from: (table: string) => {
    select: (cols: string) => { eq: (col: string, value: string) => PromiseLike<{ data: { id: string }[] | null; error?: { message?: string } | null }> };
  };
};

export async function fetchAdminUserIds(db: Db): Promise<Set<string>> {
  const { data, error } = await db.from("app_users").select("id").eq("role", "admin");
  if (error || !data) throw new Error("Could not load the Desk role filter.");
  return new Set((data ?? []).map((row) => row.id));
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
