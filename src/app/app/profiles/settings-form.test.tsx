// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PROFILE_SETTINGS_COLUMNS, readProfileSettings, type SettingsSaveResult } from "@/lib/match/profile-settings";
import { SettingsForm } from "./settings-form";

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/app/app/match/actions", () => ({ saveProfileSettings: mocks.save }));
vi.mock("@/components/push-alerts", () => ({ PushAlertsControl: () => null }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderSettings(available = [...PROFILE_SETTINGS_COLUMNS]) {
  return render(<SettingsForm
    profileId="mine"
    pauseStatus="active"
    values={readProfileSettings({ status: "active", hide_from_cities: ["Former city", "Delhi"], hide_from_communities: ["Brahmin", "Lingayat"] })}
    available={available}
    communities={["Brahmin", "Jain", "Lingayat"]}
    cities={["Delhi", "Mumbai"]}
  />);
}

describe("Settings form", () => {
  it("shows all chosen names in both collapsed pickers and updates them as choices change", () => {
    renderSettings();
    const communities = screen.getByText("Hide from these communities").closest("summary")!;
    const cities = screen.getByText("Hide from these cities").closest("summary")!;
    expect(communities.closest("details")!.open).toBe(false);
    expect(cities.closest("details")!.open).toBe(false);
    for (const [summary, names] of [[communities, ["Brahmin", "Lingayat"]], [cities, ["Former city", "Delhi"]]] as const) {
      expect(within(summary).getByText("2 selected")).toBeTruthy();
      for (const name of names) expect(within(summary).getByText(name)).toBeTruthy();
    }

    const communityPicker = communities.closest("details")!;
    communityPicker.open = true;
    fireEvent.click(within(communityPicker).getByRole("checkbox", { name: "Jain" }));
    fireEvent.click(within(communityPicker).getByRole("checkbox", { name: "Brahmin" }));
    expect(within(communities).getByText("Jain")).toBeTruthy();
    expect(within(communities).queryByText("Brahmin")).toBeNull();
    fireEvent.click(within(communityPicker).getByRole("button", { name: "Clear choices" }));
    expect(within(communities).getByText("0 selected")).toBeTruthy();
    expect(within(communities).queryByText("Jain")).toBeNull();
    expect(within(cities).getByText("2 selected")).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([
    ["Hide from these communities", "Jain", "hide_from_communities", ["Brahmin", "Lingayat"]],
    ["Hide from these cities", "Mumbai", "hide_from_cities", ["Former city", "Delhi"]],
  ] as const)("closes %s with Done without submitting the form", (label, choice, field, previous) => {
    renderSettings();
    const form = screen.getByRole<HTMLFormElement>("form", { name: "Profile settings" });
    const summary = screen.getByText(label).closest("summary")!;
    const picker = summary.closest("details")!;
    picker.open = true;
    const search = within(picker).getByRole<HTMLInputElement>("searchbox");
    fireEvent.change(search, { target: { value: choice } });
    fireEvent.click(within(picker).getByRole("checkbox", { name: choice }));

    fireEvent.click(within(picker).getByRole("button", { name: "Done" }));
    expect(picker.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    expect(within(summary).getByText("3 selected")).toBeTruthy();
    expect(within(summary).getByText(choice)).toBeTruthy();
    expect(new FormData(form).getAll(field)).toEqual([...previous, choice]);
    expect(mocks.save).not.toHaveBeenCalled();

    picker.open = true;
    expect(search.value).toBe("");
    fireEvent.click(within(picker).getByRole("button", { name: "Clear choices" }));
    fireEvent.click(within(picker).getByRole("button", { name: "Done" }));
    expect(picker.open).toBe(false);
    expect(within(summary).getByText("0 selected")).toBeTruthy();
    expect(new FormData(form).getAll(field)).toEqual([]);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("keeps Save disabled until a setting changes", () => {
    renderSettings();
    const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Contact release" }), { target: { value: "never" } });
    expect(save.disabled).toBe(false);
    fireEvent.change(screen.getByRole("combobox", { name: "Contact release" }), { target: { value: "sent_interest" } });
    expect(save.disabled).toBe(true);
  });

  it("uses a labelled native select and lets members uncheck a city no longer in the catalog", async () => {
    let finish!: (result: SettingsSaveResult) => void;
    mocks.save.mockImplementation(() => new Promise<SettingsSaveResult>((resolve) => { finish = resolve; }));
    renderSettings();
    const form = screen.getByRole<HTMLFormElement>("form", { name: "Profile settings" });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" }).disabled).toBe(true);
    const contact = screen.getByRole<HTMLSelectElement>("combobox", { name: "Contact release" });
    expect(contact.tagName).toBe("SELECT");
    fireEvent.change(contact, { target: { value: "never" } });
    const hideLastSeen = screen.getByRole<HTMLInputElement>("switch", { name: "Hide last seen" });
    fireEvent.click(hideLastSeen);
    const city = screen.getByText("Hide from these cities").closest("details")!;
    city.open = true;
    const citySearch = screen.getByRole("searchbox", { name: /Hide from these cities/ });
    fireEvent.change(citySearch, { target: { value: "former" } });
    expect(fireEvent.keyDown(citySearch, { key: "Enter" })).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: "Former city" }));
    expect(new FormData(form).getAll("hide_from_cities")).toEqual(["Delhi"]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" }).disabled).toBe(false);

    fireEvent.submit(form);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" }).disabled).toBe(true);
    await act(async () => finish({ kind: "error", message: "Please try again." }));
    expect(screen.getByRole("alert").textContent).toBe("Please try again.");
    expect(contact.value).toBe("never");
    expect(hideLastSeen.checked).toBe(true);
    expect(new FormData(form).getAll("hide_from_cities")).toEqual(["Delhi"]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" }).disabled).toBe(false);

    mocks.save.mockResolvedValue({ kind: "saved", status: "active" });
    fireEvent.submit(form);
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mocks.save.mock.calls[1][1].get("contact_release_mode")).toBe("never");
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" }).disabled).toBe(true);
    });
  });

  it("does not show fields the underlying schema cannot save", () => {
    renderSettings(["hide_last_seen"]);
    expect(screen.getByRole("switch", { name: "Hide last seen" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Contact release" })).toBeNull();
    expect(screen.queryByText("Hide from these cities")).toBeNull();
    expect(screen.getByText(/Only profile settings available/)).toBeTruthy();
  });
});
