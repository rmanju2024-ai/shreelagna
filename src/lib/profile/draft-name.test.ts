import { describe, expect, it } from "vitest";
import {
  applyDraftIdentity,
  defaultProfileName,
  googleAccountName,
  isReusableCreateDraftName,
  isStarterProfileName,
  nameFromLoginEmail,
  pickReusableCreateDraft,
  shownProfileName,
  surnameFromFullName,
} from "./draft-name";

describe("draft profile name from login", () => {
  it("turns the email local part into a readable name", () => {
    expect(nameFromLoginEmail("ram.iyer@gmail.com")).toBe("Ram Iyer");
    expect(nameFromLoginEmail("mramamurthy@gmail.com")).toBe("Mramamurthy");
    expect(nameFromLoginEmail("asha_devi-99@yahoo.com")).toBe("Asha Devi");
  });

  it("prefers the email name over a Google display name", () => {
    expect(
      defaultProfileName({
        email: "priya.sharma@gmail.com",
        displayName: "Something Else",
        googleName: "Priya Google",
      }),
    ).toBe("Priya Sharma");
  });

  it("falls back to Google or display when the email has no letters", () => {
    expect(defaultProfileName({ email: "12345@gmail.com", googleName: "Ananya Rao" })).toBe("Ananya Rao");
  });

  it("treats New profile as a starter label", () => {
    expect(isStarterProfileName("New profile")).toBe(true);
    expect(isStarterProfileName("Another profile")).toBe(true);
    expect(isStarterProfileName("Priya Sharma")).toBe(false);
  });

  it("reopens the newest email-named draft instead of creating another profile", () => {
    const login = defaultProfileName({ email: "ram.iyer@gmail.com" });
    expect(isReusableCreateDraftName("Ram Iyer", login)).toBe(true);
    expect(isReusableCreateDraftName("Meera Iyer", login)).toBe(false);
    const newest = pickReusableCreateDraft(
      [
        { id: "live", status: "active", subject_full_name: "Ram Iyer" },
        { id: "old-draft", status: "draft", subject_full_name: "Ram Iyer" },
        { id: "new-draft", status: "draft", subject_full_name: "Ram Iyer" },
      ],
      login,
    );
    expect(newest).toMatchObject({ id: "new-draft" });
  });

  it("shows the login name when the stored draft is still a starter", () => {
    expect(shownProfileName("New profile", { email: "kavya.nair@gmail.com" })).toBe("Kavya Nair");
    expect(shownProfileName("Meera Iyer", { email: "kavya.nair@gmail.com" })).toBe("Meera Iyer");
  });

  it("takes a surname from a two-word name", () => {
    expect(surnameFromFullName("Ram Iyer")).toBe("Iyer");
    expect(surnameFromFullName("Ram")).toBe("");
  });

  it("reads Google metadata names", () => {
    expect(googleAccountName({ full_name: "Sita Rao" })).toBe("Sita Rao");
  });

  it("does not rename an existing member when staff save a later chapter", () => {
    const raw: { subject_full_name?: unknown; surname?: unknown } = { subject_full_name: "", surname: "" };
    applyDraftIdentity(raw, {
      storedName: "Meera Iyer",
      storedSurname: "Iyer",
      email: "staff.desk@marriageconnect.in",
    });
    expect(raw.subject_full_name).toBe("Meera Iyer");
    expect(raw.surname).toBe("Iyer");
  });

  it("uses the member email, not a starter label, when the draft is still unnamed", () => {
    const raw: { subject_full_name?: unknown; surname?: unknown } = {
      subject_full_name: "New profile",
      surname: "—",
    };
    applyDraftIdentity(raw, { storedName: "New profile", email: "asha.nair@gmail.com" });
    expect(raw.subject_full_name).toBe("Asha Nair");
    expect(raw.surname).toBe("Nair");
  });
});
