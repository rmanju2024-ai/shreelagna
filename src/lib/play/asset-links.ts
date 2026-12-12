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

export function buildAssetLinks(): AssetLinkStatement[] {
  const fingerprints = playSha256Fingerprints();
  if (!fingerprints.length) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: playPackageName(),
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
