// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureCreateDraft } from "@/app/app/profiles/actions";
import { emptyFormLists } from "@/lib/profile/form-lists";
import { ProfileForm } from "./profile-form";

vi.mock("@/app/app/profiles/actions", () => ({
  saveProfile: vi.fn(),
  ensureCreateDraft: vi.fn(),
}));
vi.mock("@/app/app/profiles/mobile-otp-field", () => ({ MobileOtpField: () => null }));
vi.mock("@/app/app/profiles/album-viewer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/app/profiles/album-viewer")>();
  return {
    ...actual,
    saveAlbumPhotos: vi.fn().mockResolvedValue({ photos: [{ id: "m1", storage_path: "p" }], error: null }),
  };
});

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  Object.defineProperty(HTMLElement.prototype, "scrollBy", {
    configurable: true,
    value: vi.fn(),
  });
});

const props = { lists: emptyFormLists(), religions: [], communities: [] };

describe("profile onboarding", { timeout: 20_000 }, () => {
  it("uses the same atelier section chrome as edit and keeps birth date in Personal", () => {
    const { container } = render(<ProfileForm {...props} />);
    expect(screen.getByRole("tablist", { name: /create profile sections/i })).toBeTruthy();
    expect(screen.getByText(/1 of 7 · photos/i)).toBeTruthy();
    expect(container.querySelector(".studio-jewel.is-current")?.textContent).toMatch(/Photos/i);
    expect(screen.getByRole("button", { name: /add a photo to continue/i })).toBeTruthy();
    expect(screen.getByText(/fields marked/i).textContent).toMatch(/\*\s*are mandatory/i);
    const birthDates = container.querySelectorAll('input[name="date_of_birth"]');
    expect(birthDates).toHaveLength(1);
    expect(birthDates[0].closest(".wizard-panel")?.getAttribute("data-step")).toBe("2");
    expect(birthDates[0].closest("section")?.querySelector(".form-3d-kicker")?.textContent).toBe("Personal");
    expect(container.querySelector('[name="birth_city"]')?.closest("details")).toBeNull();
  });

  it("asks the family manager for permission before the first save", () => {
    const { container } = render(<ProfileForm {...props} startStep={2} />);
    const findConsent = () => container.querySelector<HTMLInputElement>('[name="family_consent"]');
    expect(findConsent()).toBeNull();
    const familyChoice = [...container.querySelectorAll("label.choice-3d")].find((label) =>
      label.querySelector("strong")?.textContent === "Family",
    );
    expect(familyChoice).toBeTruthy();
    fireEvent.click(familyChoice!.querySelector('input[type="radio"]')!);
    const checkbox = findConsent()!;
    expect(checkbox.required).toBe(true);
    expect(checkbox.checked).toBe(false);
    fireEvent.click(checkbox);
    expect(checkbox.form && new FormData(checkbox.form).get("family_consent")).toBe("confirmed");
  });

  it("opens the photo picker on the first tap and only then starts the draft", async () => {
    vi.mocked(ensureCreateDraft).mockResolvedValue({ ok: true, id: "draft-1" });
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, assign },
    });
    const { container } = render(<ProfileForm {...props} userId="u1" />);
    expect(ensureCreateDraft).not.toHaveBeenCalled();
    const file = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(file).toBeTruthy();
    fireEvent.change(file, {
      target: { files: [new File(["x"], "face.jpg", { type: "image/jpeg" })] },
    });
    await waitFor(() => expect(ensureCreateDraft).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/app/profiles/new?draft=draft-1&step=1"));
  });

  it("lets a saved draft continue without repeating the attestation", () => {
    const { container } = render(
      <ProfileForm {...props} values={{ id: "profile", creator_relationship: "parent" }} startStep={7} />,
    );
    expect(container.querySelector('[name="family_consent"]')).toBeNull();
    expect(screen.getByText("Partner preference", { selector: ".form-3d-title" })).toBeTruthy();
    expect(screen.getByText("Save & Finish", { selector: "button" })).toBeTruthy();
  });

  it("preserves previously saved Kundali fields on the open faith panel", () => {
    const { container } = render(
      <ProfileForm
        {...props}
        startStep={6}
        values={{
          id: "saved-draft",
          birth_time: "06:30",
          birth_city: "Mysuru",
        }}
      />,
    );
    const form = container.querySelector("form")!;
    expect(new FormData(form).get("birth_time")).toBe("06:30");
    expect(new FormData(form).get("birth_city")).toBe("Mysuru");
  });
});
