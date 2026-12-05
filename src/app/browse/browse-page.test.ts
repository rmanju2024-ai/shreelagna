import { beforeEach, expect, it, vi } from "vitest";
import { emptyBrowseBuckets } from "@/lib/match/browse-match";
import BrowsePage from "./page";

const deps = vi.hoisted(() => ({
  getAuth: vi.fn(),
  ensureAppUser: vi.fn(),
  listOwnProfiles: vi.fn(),
  loadFaithCatalog: vi.fn(),
  discoverResults: vi.fn(),
  loadDiscoverPhotos: vi.fn(),
  readOwner: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getAuth: deps.getAuth, ensureAppUser: deps.ensureAppUser }));
vi.mock("@/components/chrome-layout", () => ({ InnerShell: () => null }));
vi.mock("@/lib/profile/own-profile", () => ({ listOwnProfiles: deps.listOwnProfiles }));
vi.mock("@/lib/profile/load-form-lists", () => ({ loadFaithCatalog: deps.loadFaithCatalog }));
vi.mock("@/lib/match/browse-results", async (original) => ({
  ...await original<typeof import("@/lib/match/browse-results")>(),
  discoverResults: deps.discoverResults,
}));
vi.mock("@/lib/match/browse-query", async (original) => ({
  ...await original<typeof import("@/lib/match/browse-query")>(),
  loadDiscoverPhotos: deps.loadDiscoverPhotos,
}));

beforeEach(() => {
  vi.resetAllMocks();
  deps.getAuth.mockResolvedValue({
    user: { id: "member" },
    supabase: {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: deps.readOwner }) }) }),
    },
  });
  deps.ensureAppUser.mockResolvedValue({ id: "member", active_profile_id: "my-profile" });
  deps.listOwnProfiles.mockResolvedValue([{ id: "my-profile" }]);
  deps.readOwner.mockResolvedValue({ data: { id: "my-profile", status: "active", profile_type: "vadhu" } });
  deps.discoverResults.mockResolvedValue({ lists: emptyBrowseBuckets(), cards: new Map(), viewNotes: {} });
  deps.loadDiscoverPhotos.mockResolvedValue(new Map());
  deps.loadFaithCatalog.mockResolvedValue({ religions: [{ name: "Hindu" }], communities: [] });
});

it("keeps guest and restricted filter requests out of the lookup tables", async () => {
  deps.getAuth.mockResolvedValueOnce({ user: null, supabase: null });
  const searchParams = Promise.resolve({ filterPage: "1", view: "custom" });
  await BrowsePage({ searchParams });
  deps.readOwner.mockResolvedValue({ data: { id: "my-profile", status: "rejected" } });
  await BrowsePage({ searchParams });
  expect(deps.loadFaithCatalog).not.toHaveBeenCalled();
  expect(deps.discoverResults).not.toHaveBeenCalled();
});

it("loads filter lookups only when the eligible member opens the editor", async () => {
  await BrowsePage({ searchParams: Promise.resolve({}) });
  await BrowsePage({ searchParams: Promise.resolve({ all: "1", view: "custom", city: "Mysuru" }) });
  expect(deps.discoverResults).toHaveBeenCalledTimes(2);
  expect(deps.loadFaithCatalog).not.toHaveBeenCalled();
  await BrowsePage({ searchParams: Promise.resolve({ filterPage: "1", view: "custom" }) });
  expect(deps.loadFaithCatalog).toHaveBeenCalledOnce();
});
