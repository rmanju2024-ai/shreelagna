// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyFormLists } from "@/lib/profile/form-lists";
import { ProfileForm } from "./profile-form";

vi.mock("@/app/app/profiles/actions", () => ({
  saveProfile: vi.fn(),
  ensureCreateDraft: vi.fn(),
}));
vi.mock("@/app/app/profiles/mobile-otp-field", () => ({
  MobileOtpField: () => <div data-testid="mobile-otp" />,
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

const lists = emptyFormLists();
const shared = {
  lists,
  religions: [{ id: "r1", name: "Hindu" }],
  communities: [{ id: "c1", name: "Community", religion_id: "r1" }],
  values: {
    id: "p1",
    member_code: "MC-KA-F-1",
    subject_full_name: "Chinnamma",
    profile_type: "vadhu" as const,
    creator_relationship: "self",
    date_of_birth: "1998-01-01",
  },
};

describe("profile form surface — create / edit look the same", () => {
  it(
    "happy: create and edit personal panels share kickers, titles, and date of birth",
    () => {
      const create = render(<ProfileForm {...shared} mode="create" />);
      const createPersonal = [...create.container.querySelectorAll("section")].find(
        (node) => node.querySelector(".form-3d-title")?.textContent === "Your details",
      );
      expect(createPersonal?.querySelector(".form-3d-kicker")?.textContent).toBe("Personal");
      expect(createPersonal?.querySelector('input[name="date_of_birth"]')).toBeTruthy();
      expect(screen.getByText(/Profile/).textContent).toContain("MC-KA-F-1");
      create.unmount();

      const edit = render(<ProfileForm {...shared} mode="edit" section="personal" />);
      const editPersonal = edit.container.querySelector("section.form-3d-panel");
      expect(editPersonal?.querySelector(".form-3d-kicker")?.textContent).toBe("Personal");
      expect(editPersonal?.querySelector(".form-3d-title")?.textContent).toBe("Your details");
      expect(editPersonal?.querySelector('input[name="date_of_birth"]')).toBeTruthy();
      expect(within(edit.container).getByText(/Profile/).textContent).toContain("MC-KA-F-1");
    },
    15_000,
  );

  it("happy: partner preference kicker matches across create and edit", () => {
    const create = render(<ProfileForm {...shared} mode="create" startStep={7} />);
    const createPartner = create.container.querySelector(".wizard-panel.is-current");
    expect(createPartner?.querySelector(".form-3d-kicker")?.textContent).toBe("Partner preference");
    expect(createPartner?.querySelector(".form-3d-title")?.textContent).toBe("Partner preference");
    create.unmount();
    const edit = render(<ProfileForm {...shared} mode="edit" section="partner" />);
    expect(edit.container.querySelector(".form-3d-kicker")?.textContent).toBe("Partner preference");
    expect(edit.container.querySelector(".form-3d-title")?.textContent).toBe("Partner preference");
  });

  it("happy: create pre-fills the full name from the login email", () => {
    const { container } = render(
      <ProfileForm {...shared} values={{ ...shared.values, subject_full_name: "New profile" }} loginEmail="ram.iyer@gmail.com" />,
    );
    expect((container.querySelector('input[name="subject_full_name"]') as HTMLInputElement).value).toBe("Ram Iyer");
    expect((container.querySelector('input[name="surname"]') as HTMLInputElement).value).toBe("Iyer");
  });

  it("unhappy: edit faith no longer hides date of birth in a different chapter", () => {
    const { container } = render(<ProfileForm {...shared} mode="edit" section="faith" />);
    expect(container.querySelector('input[name="date_of_birth"]')).toBeNull();
    expect(container.querySelector(".form-3d-kicker")?.textContent).toBe("Faith & Kundali");
    expect(container.querySelector(".form-3d-title")?.textContent).toBe("Faith & Kundali");
  });

  it("happy: create and edit keep place checkbox full-width so income/work fields stay aligned", () => {
    const create = render(<ProfileForm {...shared} mode="create" startStep={2} />);
    expect(create.container.querySelector(".place-same.form-span-all")).toBeTruthy();
    expect(create.container.querySelector(".form-fields")).toBeTruthy();
    create.unmount();
    const edit = render(<ProfileForm {...shared} mode="edit" section="personal" />);
    expect(edit.container.querySelector(".place-same.form-span-all")).toBeTruthy();
  });

  it("happy: changing a Select3d field in section edit reveals Done submit (not a silent leave)", () => {
    const listsWithBlood = {
      ...lists,
      bloodGroups: ["A+", "B+", "O+"],
    };
    const { container } = render(
      <ProfileForm
        {...shared}
        lists={listsWithBlood}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
      />,
    );
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^save$/i }).getAttribute("aria-disabled")).toBe("true");

    const blood = container.querySelector('select[name="blood_group"]')?.closest(".select-3d");
    expect(blood).toBeTruthy();
    fireEvent.click(within(blood as HTMLElement).getByRole("button"));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /^a\+$/i }));

    expect(screen.getByRole("link", { name: /^cancel$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^cancel$/i }).getAttribute("href")).toBe("/app/profiles/p1");
  });

  it("happy: saved=1 clears dirty so footer Done is a leave link again", () => {
    const listsWithBlood = { ...lists, bloodGroups: ["A+", "B+", "O+"] };
    const { container, rerender } = render(
      <ProfileForm
        {...shared}
        lists={listsWithBlood}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
      />,
    );
    const blood = container.querySelector('select[name="blood_group"]')?.closest(".select-3d");
    fireEvent.click(within(blood as HTMLElement).getByRole("button"));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /^a\+$/i }));
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();

    rerender(
      <ProfileForm
        {...shared}
        lists={listsWithBlood}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
        saved
      />,
    );
    expect(screen.getByRole("button", { name: /^save$/i }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
  });

  it("unhappy: no field change keeps Done as leave link (nothing to save)", () => {
    render(
      <ProfileForm
        {...shared}
        lists={{ ...lists, bloodGroups: ["A+", "B+"] }}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
      />,
    );
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^save$/i }).getAttribute("aria-disabled")).toBe("true");
  });

  it("edge: after saved=1, another Select3d change reveals Done submit again", () => {
    const listsWithBlood = { ...lists, bloodGroups: ["A+", "B+", "O+"] };
    const { container } = render(
      <ProfileForm
        {...shared}
        lists={listsWithBlood}
        mode="edit"
        section="personal"
        cancelHref="/app/profiles/p1"
        saved
      />,
    );
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();

    const blood = container.querySelector('select[name="blood_group"]')?.closest(".select-3d");
    fireEvent.click(within(blood as HTMLElement).getByRole("button"));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /^b\+$/i }));
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^cancel$/i })).toBeTruthy();
  });

  it("happy: HopePicker change on partner section reveals Done submit", async () => {
    const listsWithHopes = {
      ...lists,
      marital: [
        { value: "Never married", label: "Never married" },
        { value: "Divorced", label: "Divorced" },
      ],
      tongues: ["Kannada", "Tamil"],
    };
    render(
      <ProfileForm
        {...shared}
        lists={listsWithHopes}
        mode="edit"
        section="partner"
        cancelHref="/app/profiles/p1"
      />,
    );
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: /choose/i })[0]);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByText(/^never married$/i));
    await waitFor(() =>
      expect(document.querySelector('form.form-3d button[type="submit"]')?.textContent).toMatch(/^Save$/),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: /^done$/i }));
    expect(screen.getByRole("button", { name: /^save$/i })).toHaveProperty("type", "submit");
    expect(screen.getByRole("link", { name: /^cancel$/i })).toBeTruthy();
  });
});
