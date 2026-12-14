const APK_PACKAGE = "in.marriageconnect.app";
const CALLBACK_HOST = "www.marriageconnect.in/auth/callback";

export function shouldHandOffToApk(opts: {
  wantsApp: boolean;
  alreadyInApp: boolean;
  openedByApp: boolean;
  webFallback: boolean;
}): boolean {
  return opts.wantsApp && !opts.alreadyInApp && !opts.openedByApp && !opts.webFallback;
}

function callbackQuery(code: string, state: string): string {
  const q = new URLSearchParams({ code, state, inapp: "1" });
  return q.toString();
}

/** Custom scheme the sideloaded APK can catch without Digital Asset Links. */
export function apkCustomSchemeUrl(code: string, state: string): string {
  return `marriageconnect://auth/callback?${callbackQuery(code, state)}`;
}

/**
 * Chrome intent that forces the Capacitor package even when https App Links
 * are not verified (typical for an APK installed outside Play / TWA).
 */
export function apkIntentUrl(code: string, state: string): string {
  const path = `${CALLBACK_HOST}?${callbackQuery(code, state)}`;
  return `intent://${path}#Intent;scheme=https;package=${APK_PACKAGE};end`;
}

export function apkResumeHtml(code: string, state: string): string {
  const intent = apkIntentUrl(code, state);
  const custom = apkCustomSchemeUrl(code, state);
  const web = `https://www.marriageconnect.in/auth/callback?${callbackQuery(code, state)}&web=1`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Return to Marriage Connect</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #1a0f12; color: #f8f1e8; }
    main { max-width: 22rem; padding: 1.5rem; text-align: center; }
    a { display: inline-block; margin-top: 1rem; padding: 0.85rem 1.2rem; border-radius: 999px; background: #7a1f2b; color: #fff; text-decoration: none; font-weight: 600; }
    p { line-height: 1.45; color: #ead9c8; }
  </style>
</head>
<body>
  <main>
    <h1>Open the app</h1>
    <p>Google sign-in finished in Chrome. Continue in Marriage Connect to stay signed in on the APK.</p>
    <p><a id="open" href="${intent}">Open Marriage Connect</a></p>
    <p><a href="${custom}">Use app link</a></p>
  </main>
  <script>
    (function () {
      var intent = ${JSON.stringify(intent)};
      var custom = ${JSON.stringify(custom)};
      try { window.location.replace(intent); } catch (e) {}
      setTimeout(function () {
        try { window.location.replace(custom); } catch (e2) {}
      }, 400);
    })();
  </script>
  <noscript><meta http-equiv="refresh" content="0;url=${web}" /></noscript>
</body>
</html>`;
}
