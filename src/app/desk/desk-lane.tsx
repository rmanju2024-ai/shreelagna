"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const QUEUE = [
  { href: "/desk/profiles", label: "Review", hint: "Profiles in review", tone: "review" },
  { href: "/desk/started", label: "Started", hint: "Unfinished profiles", tone: "started" },
  { href: "/desk/media", label: "Media", hint: "Uploads to review", tone: "media" },
] as const;

const CASES = [
  { href: "/desk/tickets", label: "Tickets", hint: "Family requests", tone: "tickets" },
  { href: "/desk/safety", label: "Safety", hint: "Reports and blocks", tone: "safety" },
  { href: "/desk/verification", label: "Verify", hint: "Identity checks", tone: "verify" },
] as const;

export function DeskLane({ kind }: { kind: "queue" | "cases" }) {
  const path = usePathname();
  const lanes = kind === "queue" ? QUEUE : CASES;
  if (lanes.length < 2) return null;
  return (
    <nav className="desk-lane" aria-label={kind === "queue" ? "Profile queues" : "Case queues"}>
      {lanes.map((lane) => {
        const on = path === lane.href || path.startsWith(`${lane.href}/`);
        const same = path === lane.href;
        return (
          same ? (
          <span
            key={lane.href}
            aria-current="page"
            className={`desk-lane-tab is-${lane.tone} is-on`}
          >
            <b>{lane.label}</b>
            <span>{lane.hint}</span>
          </span>
          ) : (
          <Link
            key={lane.href}
            href={lane.href}
            aria-current={on ? "page" : undefined}
            className={`desk-lane-tab is-${lane.tone}${on ? " is-on" : ""}`}
            prefetch={false}
          >
            <b>{lane.label}</b>
            <span>{lane.hint}</span>
          </Link>
          )
        );
      })}
    </nav>
  );
}
