"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/desk/analytics", label: "Overview", hint: "Profile counts" },
  { href: "/desk/analytics/place", label: "Place", hint: "State and city" },
  { href: "/desk/analytics/people", label: "People", hint: "Age, work, family" },
  { href: "/desk/analytics/health", label: "Quality", hint: "Complete and media" },
] as const;

export function AnalyticsTabs() {
  const path = usePathname() ?? "";
  return (
    <nav className="desk-tabs" aria-label="Analytics">
      {TABS.map((tab) => {
        const on = tab.href === "/desk/analytics" ? path === tab.href : path.startsWith(tab.href);
        return (
          on ? (
          <span key={tab.href} className="desk-tab is-on" aria-current="page">
            <b>{tab.label}</b>
            <small>{tab.hint}</small>
          </span>
          ) : (
          <Link key={tab.href} href={tab.href} prefetch={false} scroll={false} className="desk-tab">
            <b>{tab.label}</b>
            <small>{tab.hint}</small>
          </Link>
          )
        );
      })}
    </nav>
  );
}
