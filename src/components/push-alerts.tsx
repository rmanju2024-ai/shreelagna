"use client";

import { useEffect, useId, useState } from "react";
import { dropPushSubscription, getPushClientConfig, getPushSubscriptionStatus, savePushSubscription } from "@/app/app/alerts/push-actions";
import { useInstallApp } from "@/components/install-app";

function vapidBytes(publicKey: string): Uint8Array {
  const padding = "=".repeat((4 - (publicKey.length % 4)) % 4);
  const raw = atob((publicKey + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function permissionState(): NotificationPermission | "unsupported" {
  if (!("Notification" in window) || !navigator.serviceWorker || !("PushManager" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

const SETUP_HINT = "Push alerts are not set up on this site yet. Your in-app Alerts still work.";
type DeviceState = {
  publicKey: string;
  permission: ReturnType<typeof permissionState>;
  activeEndpoint: string | null;
};

async function localSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration?.pushManager.getSubscription();
}

async function readDevice(): Promise<DeviceState> {
  const permission = permissionState();
  const [{ publicKey }, subscription] = await Promise.all([
    getPushClientConfig(),
    permission === "granted" ? localSubscription() : null,
  ]);
  if (!subscription) return { publicKey, permission, activeEndpoint: null };
  const status = await getPushSubscriptionStatus(subscription.endpoint);
  if (!status.ok) throw new Error(status.error);
  return { publicKey, permission, activeEndpoint: status.registered ? subscription.endpoint : null };
}

export function PushAlertsControl() {
  const id = useId();
  const install = useInstallApp();
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const iosNeedsHome = Boolean(install?.ios && !install.standalone);

  useEffect(() => {
    let active = true;
    void readDevice().then((result) => {
      if (active) setDevice(result);
    }).catch(() => {
      if (active) setNote("Could not check device alerts. Try again.");
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, []);

  const on = Boolean(device?.activeEndpoint);
  const label = checking ? "Checking this device…"
    : !device ? "Device alert status is unavailable."
    : !device.publicKey ? SETUP_HINT
    : iosNeedsHome ? "On iPhone, Add to Home Screen first, then open MarriageConnect.in from the icon."
    : on ? "Device alerts are on."
    : device.permission === "denied" ? "Notifications are blocked. Allow them in your browser settings."
    : device.permission === "unsupported" ? "This browser cannot receive device alerts."
    : "Get a banner when someone views, shortlists, or sends interest.";

  async function retryCheck() {
    setChecking(true);
    setNote("");
    try {
      setDevice(await readDevice());
    } catch {
      setNote("Could not check device alerts. Try again.");
    } finally {
      setChecking(false);
    }
  }

  async function enable() {
    if (!device?.publicKey || saving) return;
    setNote("");
    setSaving(true);
    try {
      if (iosNeedsHome) {
        await install?.install();
        return;
      }
      const current = permissionState();
      const permission = current === "default" ? await Notification.requestPermission() : current;
      setDevice({ ...device, permission });
      if (permission !== "granted") {
        if (permission === "default") setNote("Permission was not granted.");
        return;
      }
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidBytes(device.publicKey) as BufferSource,
        }));
      const json = subscription.toJSON();
      const endpoint = json.endpoint ?? subscription.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!endpoint || !p256dh || !auth) {
        setNote("This browser could not set up device alerts. Try again.");
        return;
      }
      const saved = await savePushSubscription({
        endpoint,
        p256dh,
        auth,
        userAgent: navigator.userAgent,
      });
      if (!saved.ok) {
        setNote(saved.error);
        return;
      }
      setDevice({ ...device, permission, activeEndpoint: endpoint });
    } catch {
      setNote("Could not turn on device alerts. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function disable() {
    if (!device?.activeEndpoint || saving) return;
    setNote("");
    setSaving(true);
    try {
      const dropped = await dropPushSubscription(device.activeEndpoint);
      if (!dropped.ok) {
        setNote(dropped.error);
        return;
      }
      setDevice({ ...device, activeEndpoint: null });
      setNote("Device alerts are off.");
      try {
        const subscription = await localSubscription();
        if (subscription?.endpoint === device.activeEndpoint && !await subscription.unsubscribe()) throw new Error();
      } catch {
        setNote("Device alerts are off for this account, but your browser could not remove its subscription.");
      }
    } catch {
      setNote("Could not turn off device alerts. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="region" aria-labelledby={`${id}-title`}>
      <label className="set-row">
        <span>
          <b id={`${id}-title`}>Device alerts</b>
          <small id={`${id}-hint`}>{label}</small>
        </span>
        <input
          type="checkbox"
          className="set-switch"
          role="switch"
          checked={on}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-hint`}
          disabled={checking || saving || !device || (!on && (!device.publicKey || (!iosNeedsHome && device.permission === "unsupported")))}
          onChange={() => void (on ? disable() : enable())}
        />
      </label>
      {note ? <p className="push-alerts-note" role="status">{note}</p> : null}
      {!device && !checking ? <button type="button" onClick={() => void retryCheck()}>Retry</button> : null}
    </div>
  );
}
