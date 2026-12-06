import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

function worker(fetchImpl: ReturnType<typeof vi.fn>) {
  const handlers = new Map<string, (event: unknown) => void>();
  const claim = vi.fn().mockResolvedValue(undefined);
  const skipWaiting = vi.fn().mockResolvedValue(undefined);
  const cacheStore = new Map<string, Map<string, Response>>();
  const caches = {
    open: vi.fn(async (name: string) => {
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      const bucket = cacheStore.get(name)!;
      return {
        addAll: vi.fn(async (urls: string[]) => {
          for (const url of urls) bucket.set(url, new Response("shell", { status: 200 }));
        }),
        match: vi.fn(async (request: Request | string) => {
          const key = typeof request === "string" ? request : new URL(request.url).pathname;
          return bucket.get(key);
        }),
        put: vi.fn(async (request: Request | string, response: Response) => {
          const key = typeof request === "string" ? request : new URL(request.url).pathname;
          bucket.set(key, response);
        }),
      };
    }),
    keys: vi.fn(async () => [...cacheStore.keys()]),
    delete: vi.fn(async (name: string) => cacheStore.delete(name)),
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: {
      addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
      clients: { claim },
      skipWaiting,
      location: { origin: "https://marriageconnect.in" },
      registration: { showNotification: vi.fn() },
    },
    fetch: fetchImpl,
    Response,
    URL,
    caches,
  });
  const respondWith = vi.fn();
  const handle = (method: string, mode: string, url = "https://marriageconnect.in/") => {
    respondWith.mockClear();
    handlers.get("fetch")?.({
      request: { method, mode, url },
      respondWith,
    });
    return respondWith.mock.lastCall?.[0] as Promise<Response> | undefined;
  };
  return { handle, claim, skipWaiting, handlers, caches };
}

it("keeps live responses unchanged and does not intercept server actions or asset requests", async () => {
  const response = new Response("live", { status: 403 });
  const fetchImpl = vi.fn().mockResolvedValue(response);
  const { handle, handlers } = worker(fetchImpl);
  const waitUntil = vi.fn();
  handlers.get("install")?.({ waitUntil });
  await waitUntil.mock.calls[0]?.[0];
  await expect(handle("GET", "navigate")).resolves.toBe(response);
  expect(handle("POST", "navigate")).toBeUndefined();
  expect(handle("GET", "cors")).toBeUndefined();
  expect(fetchImpl).toHaveBeenCalledOnce();
});

it("serves only the static retry screen when a navigation loses connectivity", async () => {
  const { handle, handlers, claim } = worker(vi.fn().mockRejectedValue(new Error("offline")));
  const waitUntil = vi.fn();
  handlers.get("activate")?.({ waitUntil });
  await waitUntil.mock.calls[0]?.[0];
  expect(claim).toHaveBeenCalledOnce();
  const response = await handle("GET", "navigate");
  expect(response?.status).toBe(503);
  expect(response?.headers.get("Cache-Control")).toBe("no-store");
  expect(await response?.text()).toContain('<a href="">Try again</a>');
});

it("precaches shell icons and the home still for faster re-open", async () => {
  const { handlers, caches, skipWaiting } = worker(vi.fn());
  const waitUntil = vi.fn();
  handlers.get("install")?.({ waitUntil });
  await waitUntil.mock.calls[0]?.[0];
  expect(caches.open).toHaveBeenCalledWith("mc-shell-v1");
  expect(skipWaiting).toHaveBeenCalledOnce();
});
