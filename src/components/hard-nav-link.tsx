import type { ComponentPropsWithoutRef, ReactNode } from "react";

/**
 * Full document navigation. Use inside /browse so reserved paths like
 * /browse/filter and /browse/results are not soft-nav intercepted as profile ids.
 */
export function HardNavLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<"a">, "href" | "className" | "children">) {
  return (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  );
}
