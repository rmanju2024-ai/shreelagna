import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAssetLinks, playPackageName, playSha256Fingerprints } from "./asset-links";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Play Store asset links", () => {
  it("builds an empty list until fingerprints are configured", () => {
    vi.stubEnv("PLAY_PACKAGE_NAME", "in.marriageconnect.app");
    vi.stubEnv("PLAY_SHA256_CERT_FINGERPRINTS", "");
    expect(buildAssetLinks()).toEqual([]);
    expect(playPackageName()).toBe("in.marriageconnect.app");
  });

  it("emits Digital Asset Links for the Play package", () => {
    vi.stubEnv("PLAY_PACKAGE_NAME", "in.marriageconnect.app");
    vi.stubEnv(
      "PLAY_SHA256_CERT_FINGERPRINTS",
      "ab:cd:ef:01, 11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE",
    );
    expect(playSha256Fingerprints()).toEqual([
      "AB:CD:EF:01",
      "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE",
    ]);
    expect(buildAssetLinks()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "in.marriageconnect.app",
          sha256_cert_fingerprints: playSha256Fingerprints(),
        },
      },
    ]);
  });
});
