// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enrichFormLists, listsFromSeed } from "@/lib/profile/form-lists-seed";
import { ProfileForm } from "./profile-form";

vi.mock("@/app/app/profiles/actions", () => ({
  saveProfile: vi.fn(),
  ensureCreateDraft: vi.fn(),
}));
vi.mock("@/app/app/profiles/mobile-otp-field", () => ({
  MobileOtpField: ({ staffView }: { staffView?: boolean }) => (
    <div data-testid="mobile-otp">{staffView ? "staff-locked" : "member-otp"}</div>
  ),
}));

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 821px"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

const lists = enrichFormLists(listsFromSeed());
const base = {
  lists,
  religions: [
    { id: "r1", name: "Hindu" },
    { id: "r2", name: "Jain" },
  ],
  communities: [
    { id: "c1", name: "Iyer", religion_id: "r1" },
    { id: "c2", name: "Lingayat", religion_id: "r1" },
  ],
  values: {
    id: "p1",
    member_code: "MC-KA-F-9",
    subject_full_name: "Chinnamma",
    profile_type: "vadhu" as const,
    creator_relationship: "self",
    date_of_birth: "1998-01-01",
    qualification: "B.E. / B.Tech",
  },
};

function openEducation(label = /highest education|select/i) {
  const triggers = screen.getAllByRole("button").filter((btn) => {
    const text = btn.textContent ?? "";
    return /b\.e\.|select|highest/i.test(text) || label.test(text);
  });
  const education = triggers.find((btn) => {
    const field = btn.closest(".field-3d, label, .form-fields > *");
    return field?.textContent?.match(/highest education/i);
  });
  expect(education).toBeTruthy();
  fireEvent.click(education!);
  return screen.getByRole("listbox");
}

describe("Profile form pickers — create / edit / staff", () => {
  describe("happy path", () => {
    it(
      "create education step: education list has find, letter bands, options, and Done",
      () => {
        render(<ProfileForm {...base} mode="create" startStep={4} />);
        const list = openEducation();
        expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
        expect(within(list).getByRole("button", { name: /^A–F$/i })).toBeTruthy();
        expect(within(list).getByRole("option", { name: /b\.e\. \/ b\.tech/i })).toBeTruthy();
        expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
        fireEvent.change(within(list).getByPlaceholderText(/type to find/i), { target: { value: "mba" } });
        expect(within(list).getByRole("option", { name: /^mba$/i })).toBeTruthy();
        fireEvent.click(within(list).getByRole("option", { name: /^mba$/i }));
        expect(screen.queryByRole("listbox")).toBeNull();
      },
      15_000,
    );

    it("edit work: same education picker surface as create", () => {
      render(<ProfileForm {...base} mode="edit" section="work" />);
      expect(screen.getByText("Education & work", { selector: ".form-3d-kicker" })).toBeTruthy();
      const list = openEducation();
      expect(within(list).getByRole("button", { name: /^G–L$/i })).toBeTruthy();
      expect(within(list).getByRole("option", { name: /b\.e\. \/ b\.tech/i })).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("staff/admin edit uses the same picker chrome and locks mobile OTP", () => {
      const personal = render(
        <ProfileForm {...base} mode="edit" section="personal" allowMobileOtp={false} loginEmail="desk@shreelagna.test" />,
      );
      expect(screen.getByTestId("mobile-otp").textContent).toBe("staff-locked");
      expect(screen.getByDisplayValue("desk@shreelagna.test")).toBeTruthy();
      personal.unmount();
      render(<ProfileForm {...base} mode="edit" section="work" allowMobileOtp={false} />);
      const list = openEducation();
      expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
      expect(within(list).getByRole("option", { name: /ph\.d\./i })).toBeTruthy();
    });

    it("partner preference HopePicker keeps list + Done for education hopes", () => {
      render(<ProfileForm {...base} mode="edit" section="partner" />);
      const educationChoose = screen.getAllByRole("button", { name: /choose/i }).find((btn) =>
        btn.closest(".hope-picker")?.textContent?.match(/education/i),
      );
      expect(educationChoose).toBeTruthy();
      fireEvent.click(educationChoose!);
      const dialog = screen.getByRole("dialog", { name: /^education$/i });
      expect(within(dialog).getByPlaceholderText(/type to find/i)).toBeTruthy();
      expect(within(dialog).getByRole("button", { name: /^A–F$/i })).toBeTruthy();
      expect(within(dialog).getByText(/b\.e\. \/ b\.tech/i)).toBeTruthy();
      expect(within(dialog).getByRole("button", { name: /^done$/i })).toBeTruthy();
      fireEvent.click(within(dialog).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("dialog", { name: /^education$/i })).toBeNull();
    });
  });

  describe("unhappy path", () => {
    it("create education find with nonsense shows no matches and still closes on Done", () => {
      render(<ProfileForm {...base} mode="create" startStep={4} />);
      const list = openEducation();
      fireEvent.change(within(list).getByPlaceholderText(/type to find/i), {
        target: { value: "not-a-real-degree-xyz" },
      });
      expect(within(list).getByText(/no matches/i)).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("edit faith stays on faith fields — no education picker on that chapter", () => {
      render(<ProfileForm {...base} mode="edit" section="faith" />);
      expect(screen.getByText("Faith & Kundali", { selector: ".form-3d-title" })).toBeTruthy();
      expect(screen.queryByText("Highest education")).toBeNull();
      expect(screen.queryByRole("button", { name: /any education/i })).toBeNull();
    });

    it("staff partner hope picker empty find still offers Done / Cancel", () => {
      render(<ProfileForm {...base} mode="edit" section="partner" allowMobileOtp={false} />);
      const chooseButtons = screen.getAllByRole("button", { name: /choose/i });
      const educationChoose = chooseButtons.find((btn) =>
        btn.closest(".hope-picker")?.textContent?.match(/^education/i),
      );
      expect(educationChoose).toBeTruthy();
      fireEvent.click(educationChoose!);
      const dialog = screen.getByRole("dialog", { name: /^education$/i });
      fireEvent.change(within(dialog).getByPlaceholderText(/type to find/i), {
        target: { value: "zzzz-missing" },
      });
      expect(within(dialog).getByText(/no matches/i)).toBeTruthy();
      fireEvent.click(within(dialog).getByRole("button", { name: /^cancel$/i }));
      expect(screen.queryByRole("dialog", { name: /^education$/i })).toBeNull();
    });
  });
});
