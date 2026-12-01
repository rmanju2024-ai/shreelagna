"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const QUEUE = [
  { href: "/desk/profiles", label: "Review", hint: "Ready for a decision", tone: "review" },
  { href: "/desk/started", label: "Started", hint: "Signed in, not finished", tone: "started" },
  { href: "/desk/media", label: "Media", hint: "Photos, video, voice", tone: "media" },
] as const;

const CASES = [
  { href: "/desk/tickets", label: "Tickets", hint: "Family requests", tone: "tickets" },
  { href: "/desk/safety", label: "Safety", hint: "Reports and blocks", tone: "safety" },
  { href: "/desk/verification", label: "Verify", hint: "Identity checks", tone: "verify" },
] as const;

export function DeskLane({ kind }: { kind: "queue" | "cases" }) {
  const path = usePathname();
  const lanes = kind === "queue" ? QUEUE : CASES;
  return (
    <div className="desk-lane" role="tablist" aria-label={kind === "queue" ? "Review queue" : "Cases"}>
      {lanes.map((lane) => {
        const on = path === lane.href || path.startsWith(`${lane.href}/`);
        return (
          <Link
            key={lane.href}
            href={lane.href}
            role="tab"
            aria-selected={on}
            className={`desk-lane-tab is-${lane.tone}${on ? " is-on" : ""}`}
            prefetch
          >
            <b>{lane.label}</b>
            <span>{lane.hint}</span>
          </Link>
        );
      })}
    </div>
  );
}
