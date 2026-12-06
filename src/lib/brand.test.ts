import { describe, expect, it } from "vitest";
import { SITE_BRAND, SITE_DAY_LINE, SITE_PROMISE, SITE_TAGLINE, SUPPORT_EMAIL, watermarkLine } from "./brand";

describe("watermark line", () => {
  it("joins the given name with the site", () => {
    expect(watermarkLine("Rohan")).toBe(`Rohan · ${SITE_BRAND}`);
  });

  it("falls back to the site name", () => {
    expect(watermarkLine("  ")).toBe(SITE_BRAND);
  });

  it("exposes the temporary support inbox", () => {
    expect(SUPPORT_EMAIL).toBe("care.marriageconnect@gmail.com");
  });

  it("keeps the brand lines for logo, tagline, promise and day greeting", () => {
    expect(SITE_TAGLINE).toBe("Love begins here");
    expect(SITE_PROMISE).toBe("A kind place to begin a marriage.");
    expect(SITE_DAY_LINE).toBe("Have a kind day today.");
  });
});
