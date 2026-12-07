import type { ReactNode } from "react";

/**
 * Desk filter form — native GET submit.
 * Avoids useRouter() during SSR (null AppRouterContext → React #441 in production).
 */
export function SoftGetForm({
  action,
  className,
  children,
}: {
  action: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form className={className} action={action} method="get">
      {children}
    </form>
  );
}
