"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function InboxTab({
  href,
  className,
  active,
  samePathLinks = false,
  children,
}: {
  href: string;
  className: string;
  active: boolean;
  samePathLinks?: boolean;
  children: ReactNode;
}) {
  const path = usePathname();
  if (active && !samePathLinks && path === href.split("?")[0]) {
    return (
      <span className={className} aria-current="page">
        {children}
      </span>
    );
  }
  return (
    <Link href={href} prefetch={false} aria-current={active ? "page" : undefined} className={className} scroll={false}>
      {children}
    </Link>
  );
}
