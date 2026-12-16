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
  MobileOtpField: () => <input name="subject_mobile" required defaultValue="" />,
}));
vi.mock("@/app/app/profiles/media-studio", () => ({
  IntroStudio: () => null,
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

function gate(name: RegExp) {
  return screen.getByRole("button", { name });
}

describe("create / edit / desk save gates", () => {
  it("edit Personal still renders when a catalog row has no name", () => {
    expect(() =>
      render(
        <ProfileForm
          {...shared}
          religions={[{ id: "r1", name: null as unknown as string }]}
          communities={[{ id: "c1", name: null as unknown as string, religion_id: "r1" }]}
          mode="edit"
          section="personal"
          cancelHref="/app/profiles/p1"
          values={{ id: "p1", subject_full_name: "Asha", profile_type: "vadhu", creator_relationship: "self" }}
        />,
      ),
    ).not.toThrow();
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
  });

  it("create Personal: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={2} />);
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(gate(/^save & next$/i));
    expect(screen.getByRole("status").textContent).toMatch(/fill /i);
    expect(screen.getByRole("button", { name: /^close$/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Introduction: Next stays grey until a way is confirmed and filled", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={3} />);
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
    expect((screen.getByRole("button", { name: /^confirm$/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("create Education: Next turns green after * dropdowns are filled", async () => {
    const listsWithJobs = {
      ...lists,
      educations: ["B.E."],
      occupations: ["Engineer"],
    };
    const { container } = render(
      <ProfileForm {...shared} lists={listsWithJobs} mode="create" startStep={4} />,
    );
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    const panel = container.querySelector(".wizard-panel.is-current") as HTMLElement;
    const [qual, occ] = [...panel.querySelectorAll(".select-3d")] as HTMLElement[];
    fireEvent.click(within(qual).getByRole("button"));
    fireEvent.click(screen.getByRole("option", { name: /^b\.e\.$/i }));
    fireEvent.click(within(occ).getByRole("button"));
    fireEvent.click(screen.getByRole("option", { name: /^engineer$/i }));
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).not.toBe("true"));
    expect(gate(/^save & next$/i)).toHaveProperty("formNoValidate", true);
  });

  it("create Education: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={4} />);
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Family: Skip is offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={5} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^skip$/i })).toBeTruthy());
  });

  it("create Faith: Next stays grey, Skip is not offered", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={6} />);
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
  });

  it("create Faith: Next turns green after religion is picked", async () => {
    const { container } = render(<ProfileForm {...shared} mode="create" startStep={6} />);
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).toBe("true"));
    const panel = container.querySelector(".wizard-panel.is-current") as HTMLElement;
    fireEvent.click(within(panel).getAllByRole("button", { name: /select/i })[0]);
    fireEvent.click(screen.getByRole("option", { name: /^hindu$/i }));
    await waitFor(() => expect(gate(/^save & next$/i).getAttribute("aria-disabled")).not.toBe("true"));
    expect(gate(/^save & next$/i)).toHaveProperty("formNoValidate", true);
  });

  it("create Partner: last optional page shows Save & Finish, not Skip", async () => {
    render(<ProfileForm {...shared} mode="create" startStep={7} />);
    expect(screen.queryByRole("button", { name: /^skip$/i })).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: /^save & finish$/i })).toHaveProperty("disabled", false));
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
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).toBe("true"));
    expect(screen.getByRole("link", { name: /^exit$/i })).toBeTruthy();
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
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).toBe("true"));
    expect(screen.queryByRole("link", { name: /^exit$/i })).toBeNull();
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
    expect(gate(/^save$/i).getAttribute("aria-disabled")).toBe("true");
    const age = container.querySelector('select[name="pref_age_min"]');
    expect(age).toBeTruthy();
    fireEvent.change(age as HTMLSelectElement, { target: { value: "24" } });
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).toBe("false"));
  });

  it("member edit Faith: Save turns green after religion is picked", async () => {
    const { container } = render(
      <ProfileForm
        {...shared}
        mode="edit"
        section="faith"
        cancelHref="/app/profiles/p1"
        values={{ id: "p1", subject_full_name: "Asha", profile_type: "vadhu", creator_relationship: "self" }}
      />,
    );
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(within(container).getAllByRole("button", { name: /select/i })[0]);
    fireEvent.click(screen.getByRole("option", { name: /^hindu$/i }));
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).not.toBe("true"));
    expect(gate(/^save$/i)).toHaveProperty("formNoValidate", true);
  });

  it("member edit Work: Save turns green when * fields are already filled", async () => {
    const { container } = render(
      <ProfileForm
        {...shared}
        mode="edit"
        section="work"
        cancelHref="/app/profiles/p1"
        values={{
          id: "p1",
          subject_full_name: "Asha",
          profile_type: "vadhu",
          creator_relationship: "self",
          qualification: "Diploma not in list",
          occupation: "Advertising professional",
        }}
      />,
    );
    const college = container.querySelector('input[name="college_name"]') as HTMLInputElement;
    fireEvent.input(college, { target: { value: "RVCE" } });
    await waitFor(() => expect(gate(/^save$/i).getAttribute("aria-disabled")).not.toBe("true"));
  });
});
