import { describe, expect, it, vi } from "vitest";
import { inboxLastOnline, inboxPhotoPath, pageCount, pageItems, pickPrimaryPhotoMap, PROFILE_PAGE_SIZE, publicMediaUrl, thumbMediaUrl } from "./inbox-card";

describe("card photo thumbnails", () => {
  it("asks Supabase for a small resized copy instead of the original", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co/");
    expect(thumbMediaUrl("a/b.jpg")).toBe("https://x.supabase.co/storage/v1/render/image/public/profile-media/a/b.jpg?width=480&quality=72");
    expect(thumbMediaUrl("a/b.jpg", 240)).toContain("width=240");
    expect(publicMediaUrl("a/b.jpg")).toBe("https://x.supabase.co/storage/v1/object/public/profile-media/a/b.jpg");
    expect(thumbMediaUrl(null)).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("inbox cards", () => {
  it("pages 20 profiles at a time", () => {
    expect(PROFILE_PAGE_SIZE).toBe(20);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(20)).toBe(1);
    expect(pageCount(21)).toBe(2);
    const rows = Array.from({ length: 43 }, (_, i) => i + 1);
    expect(pageItems(rows, 1)).toEqual(rows.slice(0, 20));
    expect(pageItems(rows, 3)).toEqual(rows.slice(40, 43));
    expect(pageItems(rows, 99)).toEqual(rows.slice(40, 43));
  });

  it("prints last seen in IST", () => {
    const now = Date.parse("2026-09-24T12:00:00Z");
    expect(inboxLastOnline(true, "2026-09-23T06:20:17Z", now)).toBe("Seen hidden");
    expect(inboxLastOnline(false, null, now)).toBe("Not online");
    expect(inboxLastOnline(false, "2026-09-24T11:58:00Z", now)).toBe("Online");
    expect(inboxLastOnline(false, "2026-09-24T11:30:00Z", now)).toBe("Seen today");
    expect(inboxLastOnline(false, "2026-09-24T10:00:00Z", now)).toBe("Seen today");
    expect(inboxLastOnline(false, "2026-09-23T12:00:00Z", now)).toBe("Seen yesterday");
    expect(inboxLastOnline(false, "2026-09-10T12:00:00Z", now)).toBe("Seen 10 Sep");
    expect(inboxLastOnline(false, "2026-09-24T11:30:00Z", now, "hidden")).toBe("Profile is set Hidden");
    expect(inboxLastOnline(true, "2026-09-24T11:30:00Z", now, "hidden")).toBe("Profile is set Hidden");
    expect(inboxLastOnline(false, "2026-09-24T11:30:00Z", now, "deleted")).toBe("Profile is set Deleted");
    expect(inboxLastOnline(false, null, now, "banned")).toBe("Profile is set Deleted");
    expect(inboxPhotoPath({ path: "a.jpg" })).toBeNull();
    expect(inboxPhotoPath({ path: "a.jpg", accepted: true })).toBe("a.jpg");
    expect(inboxPhotoPath({ path: "a.jpg", hideUntilAccept: false })).toBe("a.jpg");
    expect(inboxPhotoPath({ path: "a.jpg", interestReceived: true })).toBeNull();
  });

  it("picks the primary photo per profile", () => {
    const map = pickPrimaryPhotoMap([
      { profile_id: "p1", storage_path: "old.jpg", is_primary: false },
      { profile_id: "p1", storage_path: "cover.jpg", is_primary: true },
      { profile_id: "p2", storage_path: "only.jpg" },
    ]);
    expect(map.get("p1")).toBe("cover.jpg");
    expect(map.get("p2")).toBe("only.jpg");
  });
});
