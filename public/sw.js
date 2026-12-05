self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  // Keep member pages network-only. The fallback contains no account data.
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fffaf2"><title>Marriage Connect · Connection unavailable</title>
<style>
body{margin:0;padding:1rem;min-height:calc(100vh - 2rem);display:grid;place-items:center;background:#fffaf2;color:#3f0e0d;font:1rem/1.5 system-ui,sans-serif}
main{max-width:28rem;padding:clamp(1rem,5vw,2rem);background:#fffdf8;border:1px solid #d5b684;border-radius:1.2rem}
h1{font-size:clamp(1.45rem,6vw,2rem);line-height:1.2;margin:.5rem 0}
a{display:inline-flex;align-items:center;min-height:44px;padding:0 1rem;border-radius:999px;background:#781f33;color:#fff;text-decoration:none;font-weight:700}
</style>
<main><b>Marriage Connect</b><h1>We couldn’t connect</h1>
<p>Check your Wi-Fi or mobile data, then try this page again.</p><a href="">Try again</a></main>
</html>`, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    },
  })));
});

self.addEventListener("push", (event) => {
  let data = { title: "MarriageConnect", body: "You have a new update.", url: "/app/alerts", tag: "house" };
  try {
    const parsed = event.data ? event.data.json() : null;
    if (parsed && typeof parsed === "object") {
      data = {
        title: String(parsed.title || data.title),
        body: String(parsed.body || data.body),
        url: String(parsed.url || data.url),
        tag: String(parsed.tag || parsed.kind || ""),
      };
    }
  } catch {
    const text = event.data ? event.data.text() : "";
    if (text) data.body = text;
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      data: { url: data.url },
      icon: "/pwa-icon-192.png",
      badge: "/pwa-icon-192.png",
      tag: data.tag || "house",
      renotify: false,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app/alerts";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate?.(url);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    }),
  );
});
