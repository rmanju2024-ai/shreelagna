// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listsFromSeed } from "@/lib/profile/form-lists-seed";
import { formValuesFromProfile, jsonPlain, profileRecordForEdit } from "@/app/app/profiles/profile-form-types";
import { ProfileForm } from "./profile-form";
import { ProfileEditScreen } from "./profile-edit-screen";

vi.mock("@/app/app/profiles/actions", () => ({
  saveProfile: vi.fn(),
  ensureCreateDraft: vi.fn(),
}));
vi.mock("@/app/app/profiles/otp-actions", () => ({
  checkMobileAvailable: vi.fn(),
  sendMobileOtp: vi.fn(),
  verifyMobileOtp: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ storage: { from: () => ({ upload: vi.fn(), remove: vi.fn() }) }, from: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), back: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/profile/load-form-lists", () => ({
  loadFaithCatalog: async () => ({
    religions: [{ id: "r1", name: "Hindu" }],
    communities: [{ id: "c1", name: "Iyer", religion_id: "r1" }],
  }),
  loadFormLists: async () => listsFromSeed(),
}));

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

/** Shape after create with only required fields — extras left null like Postgres. */
const savedRow = {
  id: "p-new",
  created_by: "u1",
  subject_full_name: "Asha Iyer",
  surname: "Iyer",
  profile_type: "vadhu",
  creator_relationship: "self",
  date_of_birth: "1998-03-12T00:00:00+00:00",
  height_cm: "160",
  mother_tongue: "Tamil",
  marital_status: "never_married",
  subject_mobile: 9876543210,
  native_country: "India",
  native_state: "Karnataka",
  native_city: "Bengaluru",
  current_country: "India",
  current_state: "Karnataka",
  current_city: "Bengaluru",
  qualification: "B.E.",
  occupation: "Engineer",
  religion_id: "r1",
  community_id: null,
  about: "We are a warm Bengaluru family seeking a kind life partner for our daughter, with shared values and respect.",
  grew_up_in: null,
  family_type: null,
  brothers_count: null,
  sisters_count: null,
  children_count: null,
  pref_age_min: null,
  pref_age_max: null,
  pref_maritals: null,
  hobby_list: null,
  rashi: null,
  birth_time: null,
  member_code: "MC-KA-F-1",
  status: "pending_review",
  religions: { name: "Hindu" },
  communities: [{ name: "Iyer" }],
};

const lists = listsFromSeed();
const shared = {
  lists,
  religions: [{ id: "r1", name: "Hindu" }],
  communities: [{ id: "c1", name: "Iyer", religion_id: "r1" }],
  loginEmail: "asha@test",
};

const sections = ["personal", "work", "family", "faith", "partner"] as const;

describe("edit after a mandatory-only create", () => {
  it("normalizes timestamptz and numeric columns for the form", () => {
    const values = formValuesFromProfile(savedRow);
    expect(values.date_of_birth).toBe("1998-03-12");
    expect(values.height_cm).toBe(160);
    expect(values.subject_mobile).toBe("9876543210");
  });

  it("plain-JSON copies a pending-review row including Date birthdays", () => {
    const row = jsonPlain({
      ...savedRow,
      date_of_birth: new Date("1998-03-12T00:00:00.000Z"),
    });
    expect(() => JSON.stringify(row)).not.toThrow();
    expect(formValuesFromProfile(row).date_of_birth).toBe("1998-03-12");
  });

  it.each(sections)("opens the %s chapter without throwing", (section) => {
    expect(() =>
      render(
        <ProfileForm
          {...shared}
          mode="edit"
          section={section}
          cancelHref="/app/profiles/p-new"
          values={formValuesFromProfile(savedRow)}
          userId="u1"
        />,
      ),
    ).not.toThrow();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
  });

  it("opens Photos after a create that only has the main photo", async () => {
    const ui = await ProfileEditScreen({
      profile: savedRow,
      me: { id: "u1", email: "asha@test", role: "member" },
      photos: [{ id: "m1", kind: "photo", storage_path: "u1/p-new/face.jpg" }],
      video: null,
      audio: null,
      memberCode: "MC-KA-F-1",
    });
    expect(() => render(ui)).not.toThrow();
    expect(screen.getByRole("tablist", { name: /edit profile sections/i })).toBeTruthy();
    expect(screen.getByText(/edit profile/i)).toBeTruthy();
    expect(screen.getByText("Main")).toBeTruthy();
  });

  it("opens Photos with an empty album without throwing", async () => {
    const ui = await ProfileEditScreen({
      profile: savedRow,
      me: { id: "u1", email: "asha@test", role: "member" },
      photos: [],
      video: null,
      audio: null,
      memberCode: "MC-KA-F-1",
    });
    expect(() => render(ui)).not.toThrow();
    expect(screen.getByText("Add main photo")).toBeTruthy();
  });

  it("opens Introduction from Edit without throwing", async () => {
    const ui = await ProfileEditScreen({
      profile: savedRow,
      me: { id: "u1", email: "asha@test", role: "member" },
      photos: [{ id: "m1", kind: "photo", storage_path: "u1/p-new/face.jpg" }],
      video: null,
      audio: null,
      memberCode: "MC-KA-F-1",
      section: "about",
    });
    expect(() => render(ui)).not.toThrow();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
  });

  it("opens Personal from Edit without throwing", async () => {
    const ui = await ProfileEditScreen({
      profile: savedRow,
      me: { id: "u1", email: "asha@test", role: "member" },
      photos: [{ id: "m1", kind: "photo", storage_path: "u1/p-new/face.jpg" }],
      video: null,
      audio: null,
      memberCode: "MC-KA-F-1",
      section: "personal",
    });
    expect(() => render(ui)).not.toThrow();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
  });
});

const threeHouse = [
  {
    name: "Smart",
    row: {
      ...savedRow,
      id: "p-smart",
      subject_full_name: "Smart",
      member_code: "MC-KA-F-2",
      status: "pending_review",
      date_of_birth: new Date("1999-01-02T00:00:00.000Z"),
    },
  },
  {
    name: "Asha Iyer",
    row: savedRow,
  },
  {
    name: "Ravi Kumar",
    row: {
      ...savedRow,
      id: "p-ravi",
      subject_full_name: "Ravi Kumar",
      surname: "Kumar",
      profile_type: "vara",
      marital_status: "divorced",
      children_count: "1",
      member_code: "MC-KA-M-3",
      status: "active",
    },
  },
] as const;

const editTabs = ["album", "personal", "about", "work", "family", "faith", "partner"] as const;

describe("edit screen for three saved profiles", () => {
  it.each(threeHouse)("strips join rows so $name can be JSON-cloned", ({ row }) => {
    const editRow = profileRecordForEdit(row);
    expect(() => JSON.stringify(editRow)).not.toThrow();
    expect(editRow).not.toHaveProperty("religions");
    expect(editRow).not.toHaveProperty("communities");
    expect(editRow.id).toBeTruthy();
    expect(editRow.subject_full_name).toBeTruthy();
  });

  it.each(
    threeHouse.flatMap(({ name, row }) => editTabs.map((tab) => ({ name, row, tab }))),
  )("opens $name on $tab without throwing", async ({ row, tab, name }) => {
    const ui = await ProfileEditScreen({
      profile: profileRecordForEdit(row),
      me: { id: "u1", email: "asha@test", role: "member" },
      photos: [{ id: "m1", kind: "photo", storage_path: "u1/face.jpg" }],
      video: null,
      audio: null,
      memberCode: typeof row.member_code === "string" ? row.member_code : undefined,
      section: tab === "album" ? undefined : tab,
    });
    expect(() => render(ui), `${name} ${tab}`).not.toThrow();
    expect(screen.getByRole("tablist", { name: /edit profile sections/i })).toBeTruthy();
  });
});
