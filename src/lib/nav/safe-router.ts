"use client";

import { useRouter } from "next/navigation";

type AppRouter = ReturnType<typeof useRouter>;

/**
 * useRouter() throws when AppRouterContext is null (seen during Desk SSR → React #441).
 * Hook still runs; the throw is after useContext, so this is safe to catch.
 */
export function useSafeRouter(): AppRouter | null {
  try {
    return useRouter();
  } catch {
    return null;
  }
}
