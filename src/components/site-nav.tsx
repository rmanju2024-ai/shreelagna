"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { NavGlyph } from "@/components/nav-icons";
import { SignOutButton } from "@/components/sign-out-button";
import { InstallAppMenuItem } from "@/components/install-app";
import { unreadLabel } from "@/lib/match/chat-ui";
import { placeMoreMenu } from "@/lib/ui/place-float";

function pathMatches(pathname: string, href: string, tab: string | null) {
  if (href === "/") return pathname === "/";
  if (href === "/app/settings") return pathname === "/app/settings";
  if (href === "/app/plans") return pathname === "/app/plans" || pathname.startsWith("/app/plans/");
  if (href === "/app/account") {
    return pathname === "/app/account" || pathname.startsWith("/app/account/");
  }
  if (href === "/app") {
    return pathname === "/app" || pathname.startsWith("/app/profiles");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

type NavItem = { href: string; label: string; icon: string; badge?: number };

function samePlace(pathname: string, href: string) {
  return pathname === href.split("?")[0];
}

function NavChip({
  item,
  overlay,
  current,
  same,
}: {
  item: NavItem;
  overlay: boolean;
  current: boolean;
  same: boolean;
}) {
  const badge = unreadLabel(item.badge ?? 0);
  const className = `nav-3d${overlay ? " is-overlay" : ""}${current ? " is-on" : ""}`;
  const body = (
    <>
      <span className="nav-3d-ico" style={{ position: "relative", overflow: "visible" }}>
        <NavGlyph name={item.icon} />
        {badge ? (
          <b
            className="nav-badge"
            style={{
              position: "absolute",
              top: -7,
              right: -10,
              zIndex: 30,
              display: "grid",
              placeItems: "center",
              minWidth: 18,
              height: 18,
              padding: "0 4px",
              borderRadius: 999,
              background: "#9f1239",
              color: "#fff",
              fontSize: badge.length > 2 ? 9 : 11,
              fontWeight: 800,
              lineHeight: "18px",
              boxShadow: "0 0 0 2px #fff",
            }}
          >
            {badge}
          </b>
        ) : null}
      </span>
      <span className="nav-3d-label">{item.label}</span>
    </>
  );
  if (same) {
    return (
      <span className={className} aria-current="page">
        {body}
      </span>
    );
  }
  return (
    <Link href={item.href} prefetch aria-current={current ? "page" : undefined} className={className}>
      {body}
    </Link>
  );
}

function MenuLink({ item, current, same }: { item: NavItem; current: boolean; same: boolean }) {
  const badge = unreadLabel(item.badge ?? 0);
  if (same) {
    return (
      <span role="menuitem" aria-current="page" className={`nav-menu-item${current ? " is-on" : ""}`}>
        <span className="nav-3d-ico">
          <NavGlyph name={item.icon} />
        </span>
        <span>{item.label}</span>
        {badge ? <b className="nav-menu-badge">{badge}</b> : null}
      </span>
    );
  }
  return (
    <Link href={item.href} role="menuitem" className={`nav-menu-item${current ? " is-on" : ""}`}>
      <span className="nav-3d-ico">
        <NavGlyph name={item.icon} />
      </span>
      <span>{item.label}</span>
      {badge ? <b className="nav-menu-badge">{badge}</b> : null}
    </Link>
  );
}

function NavGroup({
  label,
  icon,
  overlay,
  current,
  badge,
  star,
  children,
}: {
  label: string;
  icon: string;
  overlay: boolean;
  current: boolean;
  badge?: number;
  star?: "admin" | "staff";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>();
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const mark = unreadLabel(badge ?? 0);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(undefined);
      return;
    }
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      setMenuStyle(placeMoreMenu(el));
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const menu = open ? (
    <div
      ref={menuRef}
      className={`nav-menu${mobile ? " is-mobile-sheet" : ""}`}
      role="menu"
      style={menuStyle}
      onClick={() => setOpen(false)}
    >
      {children}
    </div>
  ) : null;

  return (
    <div className="nav-group" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        className={`nav-3d${overlay ? " is-overlay" : ""}${current || open ? " is-on" : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setMobile(window.matchMedia("(max-width: 820px)").matches);
          setOpen((value) => !value);
        }}
      >
        <span className="nav-3d-ico">
          <NavGlyph name={icon} />
        </span>
        <span className="nav-3d-label">{label}</span>
        {star ? (
          <span
            className={`nav-star is-${star}`}
            title={star === "admin" ? "Admin" : "Staff"}
            aria-label={star === "admin" ? "Admin" : "Staff"}
          >
            {star === "admin" ? "★★" : "★"}
          </span>
        ) : null}
        <span className="nav-3d-caret" aria-hidden>
          {"\u25BE"}
        </span>
        {mark ? <b className="nav-badge">{mark}</b> : null}
      </button>
      {menu ? createPortal(menu, document.body) : null}
    </div>
  );
}

export function HeaderNav({
  overlay,
  user,
  staff,
  needsProfile = false,
  chatUnread = 0,
  alertUnread = 0,
  likesPending = 0,
}: {
  overlay: boolean;
  user: boolean;
  staff: boolean;
  needsProfile?: boolean;
  chatUnread?: number;
  alertUnread?: number;
  likesPending?: number;
}) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const [dock, setDock] = useState(false);

  useLayoutEffect(() => {
    const mq = window.matchMedia("(max-width: 820px)");
    const root = document.documentElement;
    const syncDock = () => setDock(mq.matches);
    const pinToVisualViewport = () => {
      const vv = window.visualViewport;
      if (!vv) {
        root.style.setProperty("--mobile-dock-shift", "0px");
        return;
      }
      const obscured = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--mobile-dock-shift", `${obscured}px`);
    };
    const vv = window.visualViewport;
    syncDock();
    pinToVisualViewport();
    mq.addEventListener("change", syncDock);
    window.addEventListener("resize", pinToVisualViewport);
    window.addEventListener("scroll", pinToVisualViewport, true);
    vv?.addEventListener("resize", pinToVisualViewport);
    vv?.addEventListener("scroll", pinToVisualViewport);
    return () => {
      mq.removeEventListener("change", syncDock);
      window.removeEventListener("resize", pinToVisualViewport);
      window.removeEventListener("scroll", pinToVisualViewport, true);
      vv?.removeEventListener("resize", pinToVisualViewport);
      vv?.removeEventListener("scroll", pinToVisualViewport);
      root.style.removeProperty("--mobile-dock-shift");
    };
  }, []);
  const more: NavItem[] = [{ href: "/about", label: "About & Help", icon: "about" }];
  const registerHere = pathMatches(pathname, "/login", tab);
  const moreOn = more.some((item) => pathMatches(pathname, item.href, tab));

  const nav = (
    <nav
      aria-label="Primary"
      className={`site-nav${overlay ? " is-overlay" : ""}${dock ? " is-mobile-dock" : ""}`}
      style={
        dock
          ? {
              position: "fixed",
              left: 0,
              right: 0,
              top: "auto",
              bottom: "var(--mobile-dock-shift, 0px)",
              width: "100%",
              maxWidth: "none",
              transform: "none",
              zIndex: 9990,
            }
          : undefined
      }
    >
      <div className="site-nav-row">
        <NavChip item={{ href: "/", label: "Home", icon: "home" }} overlay={overlay} current={pathMatches(pathname, "/", tab)} same={samePlace(pathname, "/")} />
        {staff ? null : (
        <NavChip item={{ href: needsProfile ? "/app/profiles/new?from=discover" : "/browse", label: "Discover", icon: "browse" }} overlay={overlay} current={!needsProfile && pathMatches(pathname, "/browse", tab)} same={samePlace(pathname, needsProfile ? "/app/profiles/new" : "/browse")} />
        )}
        {user && !staff ? (
          <NavChip
            item={{
              href: needsProfile ? "/app/profiles/new?from=inbox" : "/app/chat",
              label: "Inbox",
              icon: "inbox",
              badge: chatUnread + likesPending + alertUnread,
            }}
            overlay={overlay}
            current={
              pathMatches(pathname, "/app/interests", tab) ||
              pathMatches(pathname, "/app/chat", tab) ||
              pathMatches(pathname, "/app/alerts", tab)
            }
            same={samePlace(pathname, needsProfile ? "/app/profiles/new" : "/app/chat")}
          />
        ) : null}
        {user ? (
          <NavChip
            item={{ href: needsProfile ? "/app/profiles/new?from=account" : "/app/account", label: "Account", icon: "account" }}
            overlay={overlay}
            current={pathMatches(pathname, "/app/account", tab)}
            same={samePlace(pathname, needsProfile ? "/app/profiles/new" : "/app/account")}
          />
        ) : pathname === "/login" ? (
          <span aria-current="page" className={`nav-3d${overlay ? " is-overlay" : ""} is-on`}>
            <span className="nav-3d-ico">
              <NavGlyph name="profile" />
            </span>
            <span className="nav-3d-label">Sign in</span>
          </span>
        ) : (
          <Link href="/login" className={`nav-3d${overlay ? " is-overlay" : ""}`}>
            <span className="nav-3d-ico">
              <NavGlyph name="profile" />
            </span>
            <span className="nav-3d-label">Sign in</span>
          </Link>
        )}
        {staff ? (
          <NavChip
            item={{ href: "/desk", label: "Desk", icon: "staff" }}
            overlay={overlay}
            current={pathMatches(pathname, "/desk", tab)}
            same={samePlace(pathname, "/desk")}
          />
        ) : null}
        <NavGroup
          label="More"
          icon="more"
          overlay={overlay}
          current={moreOn}
        >
          {more.map((item) => <MenuLink key={item.href} item={item} current={pathMatches(pathname, item.href, tab)} same={samePlace(pathname, item.href)} />)}
          <InstallAppMenuItem />
          {user ? <SignOutButton className="nav-menu-item" icon /> : null}
        </NavGroup>
      </div>
    </nav>
  );

  if (dock) return createPortal(nav, document.body);
  return nav;
}
