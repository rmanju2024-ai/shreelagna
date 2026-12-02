"use client";

import { useState } from "react";
import { sendRenewAlert } from "@/app/desk/ending/actions";
import { btnPrimary } from "@/lib/ui/classes";

export function SendRenewAlert({ profileId }: { profileId: string }) {
  const [phase, setPhase] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  return (
    <button
      type="button"
      className={`${btnPrimary} btn-3d-sm desk-renew-send`}
      disabled={phase === "sending" || phase === "sent"}
      aria-busy={phase === "sending"}
      onClick={() => {
        setPhase("sending");
        void sendRenewAlert(profileId).then((ok) => setPhase(ok ? "sent" : "failed"));
      }}
    >
      {phase === "sending" ? "Sending…" : phase === "sent" ? "Sent" : phase === "failed" ? "Try again" : "Send alert"}
    </button>
  );
}
