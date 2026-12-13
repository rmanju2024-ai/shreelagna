import { describe, expect, it } from "vitest";
import { hasDeleteConfirmation, homeAfterDeleteHref } from "./delete-confirmation";

describe("hasDeleteConfirmation", () => {
  it("accepts the confirmation word regardless of surrounding whitespace or case", () => {
    expect(hasDeleteConfirmation("DELETE")).toBe(true);
    expect(hasDeleteConfirmation(" delete ")).toBe(true);
  });

  it.each([undefined, null, "", "delete profile", "DELETE!", 42, {}])(
    "rejects an unsafe confirmation: %j",
    (value) => {
      expect(hasDeleteConfirmation(value)).toBe(false);
    },
  );
});

describe("homeAfterDeleteHref", () => {
  it("opens Home after a delete with no remaining profile", () => {
    expect(homeAfterDeleteHref()).toBe("/?deleted=1");
    expect(homeAfterDeleteHref("")).toBe("/?deleted=1");
  });

  it("names the profile that is now in use", () => {
    expect(homeAfterDeleteHref("Super Jsbs")).toBe("/?deleted=1&using=Super+Jsbs");
  });
});
