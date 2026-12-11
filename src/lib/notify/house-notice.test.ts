import { describe, expect, it } from "vitest";
import { noticeProfileListed, recordCollapsibleNotice, syncProfileViewNotices } from "./house-notice";

describe("house notice", () => {
  it("lists profiles that are still in the house, including pending review", () => {
    expect(noticeProfileListed("active")).toBe(true);
    expect(noticeProfileListed("pending_review")).toBe(true);
    expect(noticeProfileListed("draft")).toBe(true);
    expect(noticeProfileListed("banned")).toBe(false);
  });

  it("inserts once, then updates the same topic instead of creating another", async () => {
    const inserted: Record<string, unknown>[] = [];
    let existing: { id: string } | null = null;
    const updates: Record<string, unknown>[] = [];
    const db = {
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                      is() {
                        return this;
                      },
                          order() {
                            return {
                              limit() {
                                return {
                                  async maybeSingle() {
                                    return { data: existing };
                                  },
                                };
                              },
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
          async insert(row: Record<string, unknown>) {
            inserted.push(row);
            existing = { id: "n1" };
          },
          update(row: Record<string, unknown>) {
            updates.push(row);
            return { eq: () => ({ is: async () => ({}) }) };
          },
        };
      },
    };
    const payload = {
      userId: "owner-1",
      kind: "profile_view",
      title: "Soundary",
      body: "Soundary viewed your profile.",
      href: "/browse/v1",
      matchProfileId: "v1",
    };
    expect(await recordCollapsibleNotice(db, payload)).toEqual({ created: true });
    expect(await recordCollapsibleNotice(db, payload)).toEqual({ created: true });
    expect(inserted).toHaveLength(1);
  });

  it("resurfaces a shortlist alert as unread when they shortlist again", async () => {
    const updates: Record<string, unknown>[] = [];
    const terminal = {
      order() {
        return {
          limit() {
            return {
              async maybeSingle() {
                return { data: { id: "short-1" } };
              },
            };
          },
        };
      },
    };
    const chain = {
      eq() {
        return chain;
      },
      is() {
        return chain;
      },
      ...terminal,
    };
    const db = {
      from() {
        return {
          select() {
            return chain;
          },
          update(row: Record<string, unknown>) {
            updates.push(row);
            return { eq: async () => ({}) };
          },
        };
      },
    };
    expect(
      await recordCollapsibleNotice(db, {
        userId: "owner-1",
        kind: "shortlist",
        title: "Rohan",
        body: "Rohan shortlisted your profile.",
        href: "/browse/v1",
        matchProfileId: "v1",
        forProfileId: "bride-1",
      }),
    ).toEqual({ created: true });
    expect(updates[0]).toEqual(
      expect.objectContaining({
        title: "Rohan",
        body: "Rohan shortlisted your profile.",
        read_at: null,
        created_at: expect.any(String),
      }),
    );
  });

  it("fills a missing view alert and skips it when the switch is off", async () => {
    const inserted: Record<string, unknown>[] = [];
    const db = viewDb({ notify: true, inserted });
    expect(await syncProfileViewNotices(db, "owner-1", "bride-1")).toBe(true);
    expect(inserted).toEqual([
      expect.objectContaining({
        user_id: "owner-1",
        kind: "profile_view",
        title: "Soundary",
        body: "Soundary viewed your profile.",
        href: "/browse/viewer-1",
        match_profile_id: "viewer-1",
        for_profile_id: "bride-1",
      }),
    ]);
    await syncProfileViewNotices(db, "owner-1", "bride-1");
    expect(inserted).toHaveLength(1);

    const quiet: Record<string, unknown>[] = [];
    await syncProfileViewNotices(viewDb({ notify: false, inserted: quiet }), "owner-1", "bride-1");
    expect(quiet).toHaveLength(0);
  });

  it("does not reuse another profile's alert when the same person views both profiles", async () => {
    const inserted: Record<string, unknown>[] = [];
    const db = viewDb({ notify: true, inserted });
    await syncProfileViewNotices(db, "owner-1", "bride-1");
    await syncProfileViewNotices(db, "owner-1", "bride-2");
    expect(inserted.map((row) => row.for_profile_id)).toEqual(["bride-1", "bride-2"]);
  });

  it("unhappy: does not backfill view alerts for a parked / hidden listing", async () => {
    const inserted: Record<string, unknown>[] = [];
    await syncProfileViewNotices(viewDb({ notify: true, inserted, status: "hidden" }), "owner-1", "bride-1");
    expect(inserted).toHaveLength(0);
  });

  it("unhappy: does not backfill view alerts onto an admin desk login", async () => {
    const inserted: Record<string, unknown>[] = [];
    await syncProfileViewNotices(
      viewDb({ notify: true, inserted, ownerRole: "admin" }),
      "admin-1",
      "parked-1",
    );
    expect(inserted).toHaveLength(0);
  });

  it("unhappy: does not backfill view alerts onto a service desk login", async () => {
    const inserted: Record<string, unknown>[] = [];
    await syncProfileViewNotices(
      viewDb({ notify: true, inserted, ownerRole: "service" }),
      "staff-1",
      "parked-1",
    );
    expect(inserted).toHaveLength(0);
  });
});

function viewDb({
  notify,
  inserted,
  status = "active",
  ownerRole = "member",
}: {
  notify: boolean;
  inserted: Record<string, unknown>[];
  status?: string;
  ownerRole?: string;
}) {
  const notices: { id: string; match_profile_id?: string | null; for_profile_id?: string | null }[] = [];
  return {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select() {
          return chain;
        },
        eq(column: string, value: unknown) {
          filters[column] = value;
          return chain;
        },
        is(column: string, value: unknown) {
          filters[column] = value;
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        in() {
          return chain;
        },
        async maybeSingle() {
          if (table === "profiles") {
            return {
              data: {
                notify_profile_views: notify,
                status,
                created_by: "owner-1",
              },
            };
          }
          if (table === "app_users") return { data: { role: ownerRole } };
          if (table === "notices") {
            const found = notices.find((row) => row.match_profile_id === filters.match_profile_id &&
              (!("for_profile_id" in filters) || row.for_profile_id === filters.for_profile_id)) ?? null;
            return { data: found };
          }
          return { data: null };
        },
        then(resolve: (value: { data: unknown }) => void) {
          if (table === "profile_views") {
            resolve({ data: [{ viewer_profile_id: "viewer-1" }] });
            return;
          }
          if (table === "profiles") {
            resolve({ data: [{ id: "viewer-1", subject_full_name: "Soundary Rao" }] });
            return;
          }
          resolve({ data: [] });
        },
      };
      return {
        ...chain,
        async insert(row: Record<string, unknown>) {
          inserted.push(row);
          notices.push({
            id: `n${notices.length + 1}`,
            match_profile_id: row.match_profile_id as string,
            for_profile_id: row.for_profile_id as string,
          });
          return {};
        },
        update() {
          return { eq: () => ({ is: async () => ({}) }) };
        },
      };
    },
  };
}
