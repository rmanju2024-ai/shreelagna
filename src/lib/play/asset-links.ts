/** Google Play Trusted Web Activity — Digital Asset Links payload. */

export type AssetLinkStatement = {
  relation: string[];
  target: {
    namespace: "android_app";
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
};

export function playPackageName(): string {
  return (process.env.PLAY_PACKAGE_NAME || "in.marriageconnect.app").trim();
}

/** Comma- or whitespace-separated SHA-256 fingerprints (upload + optionally App Signing). */
export function playSha256Fingerprints(): string[] {
  const raw = process.env.PLAY_SHA256_CERT_FINGERPRINTS || "";
  return raw
    .split(/[,\s]+/)
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
}

/** Debug key from the installed Capacitor APK. Play App Signing can be added via env. */
const APP_DEBUG_SHA256 = "00:C6:9C:22:ED:5A:C8:5A:D2:F2:0C:98:B2:56:05:90:BE:2D:E7:9A:CF:4F:D0:D1:EB:27:3B:82:00:91:8D:1B";
const TWA_SHA256 = "A9:D0:0D:28:69:2C:D6:C8:D4:BB:3F:C6:93:1A:7F:F8:45:6E:15:81:74:6A:2B:16:04:94:49:D3:1D:53:B6:AB";

export function buildAssetLinks(): AssetLinkStatement[] {
  const extra = playSha256Fingerprints().filter((value) => value !== APP_DEBUG_SHA256);
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: playPackageName(),
        sha256_cert_fingerprints: [APP_DEBUG_SHA256, ...extra],
      },
    },
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "in.marriageconnect.www.twa",
        sha256_cert_fingerprints: [TWA_SHA256],
      },
    },
  ];
}
