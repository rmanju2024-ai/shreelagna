// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyFormLists } from "@/lib/profile/form-lists";
import { ProfileForm } from "./profile-form";

vi.mock("@/app/app/profiles/actions", () => ({
  saveProfile: vi.fn(),
  ensureCreateDraft: vi.fn(),
}));
vi.mock("@/app/app/profiles/mobile-otp-field", () => ({
  MobileOtpField: () => <input name="subject_mobile" required defaultValue="" />,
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

const lists = {
  ...emptyFormLists(),
  heights: [150, 160],
  tongues: ["Kannada"],
  marital: [{ value: "never_married", label: "Never married" }],
  countries: ["India"],
  states: ["Karnataka"],
  cities: [{ state: "Karnataka", name: "Bengaluru" }],
  educations: ["B.E."],
  occupations: ["Engineer"],
};

const shared = {
  lists,
  religions: [{ id: "r1", name: "Hindu" }],
  communities: [{ id: "c1", name: "Community", religion_id: "r1" }],
};

describe("create / edit / desk save gates", () => {
  it("create Personal: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={2} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^next$/i })).toHaveProperty("disabled", true));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Introduction: Skip is offered because nothing is required", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={3} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^skip$/i })).toBeTruthy());
    expect(screen.getByRole("button", { name: /^next$/i })).toHaveProperty("disabled", false);
  });

  it("create Education: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={4} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^next$/i })).toHaveProperty("disabled", true));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Family: Skip is offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={5} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^skip$/i })).toBeTruthy());
  });

  it("create Faith: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={6} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^next$/i })).toHaveProperty("disabled", true));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Partner: last optional page shows Save profile, not Skip", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={7} />);
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: /^save profile$/i })).toHaveProperty("disabled", false));
  });

  it("member edit Personal: Save is visible and stays grey until required fields are filled", async () => {
    render(
      <ProfileForm
        {...shared}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
        values={{ id: "p1", subject_full_name: "", profile_type: "vadhu", creator_relationship: "self" }}
      />,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: /^save$/i })).toHaveProperty("disabled", true));
    expect(screen.getByRole("link", { name: /^done$/i })).toBeTruthy();
  });

  it("desk/admin edit uses the same Save gate on Personal", async () => {
    render(
      <ProfileForm
        {...shared}
        mode="edit"
        section="personal"
        values={{ id: "p1", subject_full_name: "", profile_type: "vadhu", creator_relationship: "self" }}
      />,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: /^save$/i })).toHaveProperty("disabled", true));
    expect(screen.queryByRole("link", { name: /^done$/i })).toBeNull();
  });

  it("desk edit Partner (all optional): Save turns on after a change", async () => {
    const { container } = render(
      <ProfileForm
        {...shared}
        mode="edit"
        section="partner"
        values={{ id: "p1", subject_full_name: "Asha", profile_type: "vadhu", creator_relationship: "self" }}
      />,
    );
    const save = screen.getByRole("button", { name: /^save$/i });
    expect(save).toHaveProperty("disabled", true);
    const age = container.querySelector('select[name="pref_age_min"]');
    expect(age).toBeTruthy();
    fireEvent.change(age as HTMLSelectElement, { target: { value: "24" } });
    await waitFor(() => expect(screen.getByRole("button", { name: /^save$/i })).toHaveProperty("disabled", false));
  });
});
