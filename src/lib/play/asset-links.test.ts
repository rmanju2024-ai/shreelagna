import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAssetLinks, playPackageName, playSha256Fingerprints } from "./asset-links";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Play Store asset links", () => {
  it("includes the installed app fingerprint and the earlier TWA package", () => {
    vi.stubEnv("PLAY_PACKAGE_NAME", "in.marriageconnect.app");
    vi.stubEnv("PLAY_SHA256_CERT_FINGERPRINTS", "");
    expect(playPackageName()).toBe("in.marriageconnect.app");
    const links = buildAssetLinks();
    expect(links[0]?.target.package_name).toBe("in.marriageconnect.app");
    expect(links[0]?.target.sha256_cert_fingerprints[0]).toBe(
      "00:C6:9C:22:ED:5A:C8:5A:D2:F2:0C:98:B2:56:05:90:BE:2D:E7:9A:CF:4F:D0:D1:EB:27:3B:82:00:91:8D:1B",
    );
    expect(links[1]?.target.package_name).toBe("in.marriageconnect.www.twa");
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
    const links = buildAssetLinks();
    expect(links[0]).toEqual({
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "in.marriageconnect.app",
        sha256_cert_fingerprints: [
          "00:C6:9C:22:ED:5A:C8:5A:D2:F2:0C:98:B2:56:05:90:BE:2D:E7:9A:CF:4F:D0:D1:EB:27:3B:82:00:91:8D:1B",
          ...playSha256Fingerprints(),
        ],
      },
    });
    expect(links[1]?.target.package_name).toBe("in.marriageconnect.www.twa");
  });
});
