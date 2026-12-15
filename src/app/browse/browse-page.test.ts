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
  const page = BrowsePage({ searchParams });
  const kids = Array.isArray(page.props.children) ? page.props.children.flat() : [page.props.children];
  for (const child of kids) {
    if (!child) continue;
    // Suspense → BrowseBody → SafetyFlash + BrowseFeed
    const body = child.props?.children;
    if (!body || typeof body.type !== "function") continue;
    const settled = await body.type(body.props);
    const nested = Array.isArray(settled?.props?.children)
      ? settled.props.children.flat()
      : settled?.props?.children
        ? [settled.props.children]
        : Array.isArray(settled)
          ? settled.flat()
          : [settled];
    for (const node of nested) {
      if (!node) continue;
      if (typeof node.then === "function") await node;
      else if (typeof node.type === "function") {
        const result = node.type(node.props);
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
  // Results pages also need it so Edit filters lists every religion and community.
  expect(deps.loadFaithCatalog).toHaveBeenCalledTimes(2);
  await settleBrowse(Promise.resolve({ filterPage: "1", view: "custom" }));
  expect(deps.loadFaithCatalog).toHaveBeenCalledTimes(3);
  // Filter stays on the live feed so category tabs do not remount Discover.
  expect(deps.discoverResults).toHaveBeenCalledTimes(3);
});
