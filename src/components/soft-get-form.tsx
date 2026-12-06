"use client";

import { useRouter } from "next/navigation";
import { useTransition, type FormEvent, type ReactNode } from "react";

/** GET filters via soft navigation — keeps chrome mounted (no full reload feel). */
export function SoftGetForm({
  action,
  className,
  children,
}: {
  action: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const [key, value] of data.entries()) {
      if (key === "page") continue;
      const next = String(value).trim();
      if (next) params.append(key, next);
    }
    const href = params.size ? `${action}?${params.toString()}` : action;
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  return (
    <form
      className={className}
      action={action}
      method="get"
      onSubmit={onSubmit}
      data-pending={pending ? "1" : undefined}
      aria-busy={pending || undefined}
    >
      {children}
    </form>
  );
}
