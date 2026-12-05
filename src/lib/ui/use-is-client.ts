"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/** Match the server markup, then enable features that need the browser DOM. */
export function useIsClient() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
