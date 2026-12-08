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
vi.mock("@/components/chrome-layout", () => ({ InnerShell: ({ children }: { children: React.ReactNode }) => children }));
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

async function settleBrowse(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const page = await BrowsePage({ searchParams });
  const kids = Array.isArray(page.props.children) ? page.props.children.flat() : [page.props.children];
  for (const child of kids) {
    if (!child) continue;
    // BrowseFeed is a direct child (no nested Suspense); still accept a wrapper if present.
    const candidates = [child, child.props?.children].filter(Boolean);
    for (const feed of candidates) {
      if (typeof feed.then === "function") await feed;
      else if (typeof feed.type === "function") {
        const result = feed.type(feed.props);
        if (result != null && typeof (result as Promise<unknown>).then === "function") await result;
      }
    }
  }
}

it("keeps guest and restricted filter requests out of the lookup tables", async () => {
  deps.getAuth.mockResolvedValueOnce({ user: null, supabase: null });
  const searchParams = Promise.resolve({ filterPage: "1", view: "custom" });
  await settleBrowse(searchParams);
  deps.listOwnProfiles.mockResolvedValueOnce([{ id: "my-profile", status: "rejected" }]);
  await settleBrowse(searchParams);
  expect(deps.loadFaithCatalog).not.toHaveBeenCalled();
  expect(deps.discoverResults).not.toHaveBeenCalled();
});

it("loads faith on the Discover feed so Filter can switch like other tabs", async () => {
  await settleBrowse(Promise.resolve({}));
  expect(deps.discoverResults).toHaveBeenCalledTimes(1);
  expect(deps.loadFaithCatalog).toHaveBeenCalledOnce();
  await settleBrowse(Promise.resolve({ all: "1", view: "custom", city: "Mysuru" }));
  expect(deps.discoverResults).toHaveBeenCalledTimes(2);
  // Results pages skip faith; only feed + dedicated filter editor need it.
  expect(deps.loadFaithCatalog).toHaveBeenCalledOnce();
  await settleBrowse(Promise.resolve({ filterPage: "1", view: "custom" }));
  expect(deps.loadFaithCatalog).toHaveBeenCalledTimes(2);
  // Filter-only route still skips match RPCs until Apply.
  expect(deps.discoverResults).toHaveBeenCalledTimes(2);
});
