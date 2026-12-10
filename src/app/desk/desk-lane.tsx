"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const QUEUE = [
  { href: "/desk/profiles", label: "Review", hint: "Profiles and uploads", tone: "review" },
  { href: "/desk/started", label: "Started", hint: "Unfinished profiles", tone: "started" },
] as const;

const CASES = [
  { href: "/desk/tickets", label: "Tickets", hint: "Family requests", tone: "tickets" },
  { href: "/desk/safety", label: "Safety", hint: "Reports and blocks", tone: "safety" },
  { href: "/desk/verification", label: "Verify", hint: "Identity checks", tone: "verify" },
] as const;

const COVERS = [
  { href: "/desk/covers", label: "Paid", hint: "Requests, extend, refund", tone: "paid" },
  { href: "/desk/ending", label: "Renew", hint: "Ending and expired", tone: "renew" },
] as const;

export function DeskLane({ kind }: { kind: "queue" | "cases" | "covers" }) {
  const path = usePathname() ?? "";
  const lanes = kind === "queue" ? QUEUE : kind === "cases" ? CASES : COVERS;
  if (lanes.length < 2) return null;
  return (
    <nav className="desk-lane" aria-label={kind === "queue" ? "Profile queues" : kind === "cases" ? "Case queues" : "Cover queues"}>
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
            scroll={false}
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
