import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PROFILE_CREATE_STEPS } from "@/lib/profile/sections";

const form = [
  readFileSync(resolve(process.cwd(), "src/app/app/profiles/profile-form.tsx"), "utf8"),
  readFileSync(resolve(process.cwd(), "src/app/app/profiles/profile-form-parts.tsx"), "utf8"),
].join("\n");
const createPage = readFileSync(resolve(process.cwd(), "src/app/app/profiles/new/page.tsx"), "utf8");
const createDraft = readFileSync(resolve(process.cwd(), "src/app/app/profiles/actions.ts"), "utf8");
const css = [
  readFileSync(resolve(process.cwd(), "src/app/theme-genz.css"), "utf8"),
  readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8"),
].join("\n");
const birthDatePicker = readFileSync(resolve(process.cwd(), "src/app/app/profiles/birth-date-picker.tsx"), "utf8");

describe("guided profile creation contract", () => {
  it("contains the same guided stages as edit, with Photos first", () => {
    expect(PROFILE_CREATE_STEPS.map((step) => step.title)).toEqual([
      "Photos",
      "Personal",
      "Introduction",
      "Education & work",
      "Family",
      "Faith & Kundali",
      "Partner preference",
    ]);
    expect(form).toContain("PROFILE_CREATE_STEPS");
    expect(form).toContain("Step {step} of {total}");
    expect(form).toContain("Skip");
    expect(form).toContain("optional || ready");
    expect(form).toContain("Fields marked");
    expect(form).toContain("are mandatory");
    expect(form).toContain("Fill every * field before Save & Next turns green");
    expect(form).toContain("GateStayTip");
    expect(form).toContain("stepReason");
    expect(form).toContain("Unlocks after the main photo");
    expect(form).toContain("slot > 0");
    expect(form).toContain("onPhotosChange");
    expect(form).toContain("albumCount > 0");
    expect(form).toContain("moveWizard(2)");
    expect(form).toContain("wizardStep >= lastWizardStep");
    expect(form).toContain('form-3d-cancel');
    expect(form).toContain("IntroductionPath");
    expect(form).toContain("wizardStep === 3");
  });

  it("keeps every field mounted and only changes panel visibility", () => {
    expect(form).toContain("wizard-panel");
    expect(css).toContain(".is-wizard .wizard-panel { display: none; }");
    expect(css).toContain(".is-wizard .wizard-panel.is-current { display: block;");
  });

  it("moves the user to the first missing required field before save", () => {
    expect(form).toContain('querySelector<HTMLElement>(":invalid")');
    expect(form).toContain("setWizardStep(targetStep)");
    expect(form).toContain("reportValidity");
  });

  it("explains how a saved profile advances to review and interests", () => {
    expect(form).toContain('name="save_intent" value="draft"');
    expect(form).toContain("add a profile photo");
    expect(form).toContain("reviews the completed profile within two to three days");
    expect(form).toContain("Once approved, you can start sending interests.");
  });

  it("uses a horizontally scrollable stepper on phones", () => {
    expect(css).toContain(".profile-wizard-steps");
    expect(css).toContain("scroll-snap-type: x mandatory");
    expect(css).toContain("env(safe-area-inset-bottom)");
  });

  it("lets people progress one optional step at a time without hiding the last field", () => {
    expect(form).toContain("disabled={item.id > wizardStep}");
    // Last fields stay above the dock; wizard Next sits in document flow, not over hobbies.
    expect(css).toContain("--mobile-dock-clear: calc(4.65rem + env(safe-area-inset-bottom, 0px))");
    expect(css).toContain(".profile-studio .form-3d.is-wizard .wizard-panel.is-current");
    expect(css).toContain("padding-bottom: 1.75rem");
    expect(css).toContain(".app-main:has(.form-3d)");
    expect(css).toContain("position: static");
  });

  it("accepts birth date parts in any order before forming the final ISO date", () => {
    expect(birthDatePicker).toContain("setDay(nextDay);");
    expect(birthDatePicker).toContain("Let families choose Day, Month or Year in any order");
  });

  it("gives dropdown menus a gold hairline and cream panel", () => {
    expect(css).toContain(".select-3d-menu::after");
    expect(css).toContain(".hope-dialog::after");
    expect(css).toContain("linear-gradient(180deg, #fffef9 0%, #fbf3e4 42%, #f4e6cc 100%)");
  });

  it("pins Add another to one draft so a photo upload cannot open a different profile", () => {
    expect(createDraft).toContain("pickReusableCreateDraft");
    expect(createPage).toContain("PinDraftUrl");
    expect(createPage).toContain("pickReusableCreateDraft");
    expect(createPage).not.toContain("ensureCreateDraft(");
    expect(form).toContain("ensureCreateDraft()");
    expect(form).toContain("pickMainPhoto");
    expect(form).toContain("saveAlbumPhotos");
  });
});
