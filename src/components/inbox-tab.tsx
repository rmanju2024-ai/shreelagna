"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function InboxTab({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  const path = usePathname();
  if (path === href.split("?")[0]) {
    return (
      <span className={`${className} is-on`} aria-current="page">
        {children}
      </span>
    );
  }
  return (
    <Link href={href} prefetch className={className} scroll={false}>
      {children}
    </Link>
  );
}
