import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

function worker(fetch: ReturnType<typeof vi.fn>) {
  const handlers = new Map<string, (event: unknown) => void>();
  const claim = vi.fn().mockResolvedValue(undefined);
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: {
      addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
      clients: { claim },
    },
    fetch,
    Response,
  });
  const respondWith = vi.fn();
  const handle = (method: string, mode: string) => {
    respondWith.mockClear();
    handlers.get("fetch")?.({ request: { method, mode }, respondWith });
    return respondWith.mock.lastCall?.[0] as Promise<Response> | undefined;
  };
  return { handle, claim, handlers };
}

it("keeps live responses unchanged and does not intercept server actions or asset requests", async () => {
  const response = new Response("live", { status: 403 });
  const fetch = vi.fn().mockResolvedValue(response);
  const { handle } = worker(fetch);
  await expect(handle("GET", "navigate")).resolves.toBe(response);
  expect(handle("POST", "navigate")).toBeUndefined();
  expect(handle("GET", "cors")).toBeUndefined();
  expect(fetch).toHaveBeenCalledOnce();
});

it("serves only the static retry screen when a navigation loses connectivity", async () => {
  const { handle, handlers, claim } = worker(vi.fn().mockRejectedValue(new Error("offline")));
  const waitUntil = vi.fn();
  handlers.get("activate")?.({ waitUntil });
  expect(claim).toHaveBeenCalledOnce();
  const response = await handle("GET", "navigate");
  expect(response?.status).toBe(503);
  expect(response?.headers.get("Cache-Control")).toBe("no-store");
  expect(await response?.text()).toContain('<a href="">Try again</a>');
});
