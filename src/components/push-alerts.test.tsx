// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppRoot } from "./install-app";
import { PushAlertsControl } from "./push-alerts";

const mocks = vi.hoisted(() => ({
  config: vi.fn(),
  status: vi.fn(),
  save: vi.fn(),
  drop: vi.fn(),
}));
vi.mock("@/app/app/alerts/push-actions", () => ({
  getPushClientConfig: mocks.config,
  getPushSubscriptionStatus: mocks.status,
  savePushSubscription: mocks.save,
  dropPushSubscription: mocks.drop,
}));
const originalWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (originalWorker) Object.defineProperty(navigator, "serviceWorker", originalWorker);
  else Reflect.deleteProperty(navigator, "serviceWorker");
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.config.mockResolvedValue({ publicKey: "" });
  mocks.status.mockResolvedValue({ ok: true, registered: false });
  mocks.save.mockResolvedValue({ ok: true });
  mocks.drop.mockResolvedValue({ ok: true });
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

const endpoint = "https://example.test/notification";
function openSettings({ local = true, registered = false }: { local?: boolean; registered?: boolean } = {}) {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const subscription = { endpoint, unsubscribe, toJSON: () => ({ endpoint, keys: { auth: "auth", p256dh: "key" } }) };
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(local ? subscription : null),
    subscribe: vi.fn().mockResolvedValue(subscription),
  };
  const registration = { pushManager };
  const requestPermission = vi.fn().mockResolvedValue("granted");
  vi.stubGlobal("Notification", { permission: "granted", requestPermission });
  vi.stubGlobal("PushManager", class {});
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: vi.fn().mockResolvedValue(registration), register: vi.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) },
  });
  mocks.config.mockResolvedValue({ publicKey: "a2V5" });
  mocks.status.mockResolvedValue({ ok: true, registered });
  render(<InstallAppRoot><PushAlertsControl /></InstallAppRoot>);
  return { unsubscribe, pushManager, requestPermission, control: screen.getByRole<HTMLInputElement>("switch", { name: "Device alerts" }) };
}

describe("Turn on alerts", () => {
  it("renders the enable control without crashing when Notification is missing", async () => {
    render(
      <InstallAppRoot>
        <PushAlertsControl />
      </InstallAppRoot>,
    );
    expect(screen.getByRole("region", { name: /device alerts/i })).toBeTruthy();
    expect((await screen.findAllByText(/push alerts are not set up/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Device alerts" }).disabled).toBe(true);
  });

  it("does not mistake browser permission for a subscription", async () => {
    const { control } = openSettings({ local: false });
    await screen.findByText(/Get a banner/);
    expect(control.checked).toBe(false);
    expect(mocks.status).not.toHaveBeenCalled();
  });

  it("can re-enable an existing subscription by tapping the settings row", async () => {
    let finish!: (value: { ok: true }) => void;
    mocks.save.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { control, pushManager, requestPermission } = openSettings();
    await screen.findByText(/Get a banner/);
    expect(mocks.status).toHaveBeenCalledExactlyOnceWith(endpoint);
    expect(control.type).toBe("checkbox");
    expect(control.name).toBe(""); // Device alerts are independent of the settings form.
    expect(control.checked).toBe(false);
    expect(control.closest("label")?.classList.contains("set-row")).toBe(true);
    fireEvent.click(screen.getByText("Device alerts", { selector: "b" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ endpoint })));
    expect(control.checked).toBe(false);
    expect(control.disabled).toBe(true);
    finish({ ok: true });
    expect(await screen.findByRole("switch", { name: "Device alerts", checked: true })).toBe(control);
    expect(control.disabled).toBe(false);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("keeps the switch on after unsuccessful removal and lets the member retry", async () => {
    mocks.drop.mockResolvedValueOnce({ ok: false, error: "Could not turn off device alerts. Try again." });
    const { control, unsubscribe } = openSettings({ registered: true });
    await screen.findByText("Device alerts are on.");
    fireEvent.click(control);
    await screen.findByText("Could not turn off device alerts. Try again.");
    expect(control.checked).toBe(true);
    expect(unsubscribe).not.toHaveBeenCalled();
    fireEvent.click(control);
    await screen.findByText("Device alerts are off.");
    expect(control.checked).toBe(false);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("distinguishes browser cleanup failure from successful account removal", async () => {
    const { control, unsubscribe } = openSettings({ registered: true });
    unsubscribe.mockRejectedValueOnce(new Error("Browser rejected unsubscribe"));
    await screen.findByText("Device alerts are on.");
    fireEvent.click(control);
    await screen.findByText(/off for this account, but your browser/);
    expect(control.checked).toBe(false);
  });
});
