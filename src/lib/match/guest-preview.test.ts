import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  guestPreviewActive,
  guestPreviewFirstName,
  loadGuestPreviewCards,
  parseGuestPreviewQuery,
} from "./guest-preview";

const createServiceClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({ createServiceClient }));

describe("guest preview search", () => {
  beforeEach(() => {
    createServiceClient.mockReset();
  });

  it("strips Demo seed prefixes from guest first names", () => {
    expect(guestPreviewFirstName("Demo Aditya")).toBe("Aditya");
    expect(guestPreviewFirstName("Aditya Kumar")).toBe("Aditya");
    expect(guestPreviewFirstName("Demo")).toBe("Member");
  });

  it("parses looking-for and age without accepting junk", () => {
    expect(parseGuestPreviewQuery({
      looking: "vadhu",
      age_min: "24",
      age_max: "32",
      state: "Karnataka",
      city: "Mysuru",
      religion: "Hindu",
    })).toEqual({
      looking: "vadhu",
      ageMin: 24,
      ageMax: 32,
      state: "Karnataka",
      city: "Mysuru",
      religion: "Hindu",
    });
    expect(parseGuestPreviewQuery({ looking: "bride", age_min: "9" }).looking).toBeNull();
    expect(parseGuestPreviewQuery({ looking: "vara", age_min: "9" }).ageMin).toBeNull();
  });

  it("needs a looking-for choice before search runs", () => {
    expect(guestPreviewActive(parseGuestPreviewQuery({ state: "Karnataka" }))).toBe(false);
    expect(guestPreviewActive(parseGuestPreviewQuery({ looking: "vara" }))).toBe(true);
  });

  it("skips the database when looking-for is missing or the service client is unavailable", async () => {
    expect(await loadGuestPreviewCards(parseGuestPreviewQuery({ state: "Karnataka" }))).toEqual([]);
    expect(createServiceClient).not.toHaveBeenCalled();

    createServiceClient.mockReturnValueOnce(null);
    expect(await loadGuestPreviewCards(parseGuestPreviewQuery({ looking: "vara" }))).toEqual([]);
    expect(createServiceClient).toHaveBeenCalledTimes(1);
  });

  it("returns an empty list when the preview query throws", async () => {
    createServiceClient.mockImplementationOnce(() => {
      throw new Error("offline");
    });
    expect(await loadGuestPreviewCards(parseGuestPreviewQuery({ looking: "vadhu", age_min: "24" }))).toEqual([]);
  });

  it("maps live preview rows into locked guest cards", async () => {
    const media = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: [{ profile_id: "p1", storage_path: "photos/p1.jpg", is_primary: true }],
        error: null,
      }),
    };
    const profiles = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      then: undefined as undefined,
    };
    // Final awaited query result
    Object.assign(profiles, {
      then: (resolve: (value: unknown) => unknown) =>
        resolve({
          data: [
            {
              id: "p1",
              subject_full_name: "Demo Ananya Rao",
              profile_type: "vadhu",
              date_of_birth: "1998-01-15",
              current_city: "Bengaluru",
              current_state: "Karnataka",
              native_state: null,
              hide_photo_until_accept: false,
              religions: { name: "Hindu" },
              communities: { name: "Brahmin" },
              owner: { role: "member" },
            },
          ],
          error: null,
        }),
    });
    createServiceClient.mockReturnValueOnce({
      from: (table: string) => (table === "media" ? media : profiles),
    });

    const cards = await loadGuestPreviewCards(
      parseGuestPreviewQuery({ looking: "vadhu", age_min: "21", age_max: "35", state: "Karnataka" }),
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      id: "p1",
      name: "Ananya",
      city: "Bengaluru",
      state: "Karnataka",
      religion: "Hindu",
      community: "Brahmin",
      photoHidden: false,
    });
    // publicMediaUrl needs NEXT_PUBLIC_SUPABASE_URL; without it the path still maps as shown.
    expect(cards[0].photoUrl === null || cards[0].photoUrl?.includes("photos/p1.jpg")).toBe(true);
  });
});
