"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavGlyph } from "@/components/nav-icons";

export const DESK_ITEMS = [
  { href: "/desk/profiles", id: "queue", icon: "profile", label: "Queue", hint: "Profile and media review", group: "review", match: ["/desk/profiles", "/desk/started"] },
  { href: "/desk/tickets", id: "cases", icon: "tickets", label: "Cases", hint: "Tickets, safety, and verify", group: "review", match: ["/desk/tickets", "/desk/safety", "/desk/verification"] },
  { href: "/desk/covers", id: "covers", icon: "plans", label: "Covers", hint: "Paid requests and renewals", group: "review", match: ["/desk/covers", "/desk/ending"] },
  { href: "/desk/analytics", id: "analytics", icon: "analytics", label: "Insights", hint: "Totals and place", group: "analytics" },
  { href: "/desk/audit", id: "audit", icon: "audit", label: "Audit", hint: "Staff and admin log", group: "analytics" },
  { href: "/desk/people", id: "people", icon: "profile", label: "Members", hint: "One member file", group: "analytics" },
  { href: "/desk/look", id: "look", icon: "look", label: "Filters", hint: "Live bride and groom list", group: "analytics" },
  { href: "/desk/plans", id: "plans", icon: "plans", label: "Plans", hint: "Plan design and catalog", group: "analytics" },
  { href: "/desk/staff", id: "staff", icon: "staff", label: "Staff", hint: "Appoint and remove", group: "analytics", adminOnly: true },
] as const;

const GROUPS = [
  { id: "review", label: "Review" },
  { id: "analytics", label: "Analytics" },
] as const;

export function deskItemsFor(admin: boolean) {
  return DESK_ITEMS.filter((item) => !("adminOnly" in item && item.adminOnly) || admin);
}

function isOn(path: string, href: string, match?: readonly string[]) {
  const roots = match ?? [href];
  return roots.some((root) => path === root || path.startsWith(`${root}/`));
}

export function DeskNav({ admin }: { admin: boolean }) {
  const path = usePathname() ?? "";
  const items = deskItemsFor(admin);
  return (
    <nav className="desk-menu is-rail" aria-label="Staff desk">
      {GROUPS.map((group) => {
        const groupItems = items.filter((item) => item.group === group.id);
        if (!groupItems.length) return null;
        return (
          <div key={group.id} className="desk-menu-group" aria-label={group.label}>
            <p className="desk-menu-group-label">{group.label}</p>
            <div className="desk-menu-group-row">
              {groupItems.map((item) => {
                const on = isOn(path, item.href, "match" in item ? item.match : undefined);
                const same = path === item.href;
                const body = (
                  <>
                    <span className="desk-menu-ico" aria-hidden>
                      <NavGlyph name={item.icon} />
                    </span>
                    <b>{item.label}</b>
                  </>
                );
                if (same) {
                  return (
                    <span key={item.id} aria-current="page" className={`desk-menu-chip${on ? " is-on" : ""}`} data-desk={item.id}>
                      {body}
                    </span>
                  );
                }
                return (
                  <Link key={item.id} prefetch={false} scroll={false} href={item.href} aria-current={on ? "page" : undefined} className={`desk-menu-chip${on ? " is-on" : ""}`} data-desk={item.id}>
                    {body}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
