import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { readMemberVerification } from "./member-cases";

function dbReturning(payload: unknown, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(payload, { status }));
  const db = createClient("https://verification.test", "mock-key", {
    auth: { persistSession: false },
    global: { fetch },
  });
  return { db, fetch };
}

describe("member verification snapshot", () => {
  const latest = (status: string) => ({ id: "latest", document_type: "identity", status });

  it("uses an older open appeal for both the card and the request guard", async () => {
    const appeal = { ...latest("appealed"), id: "older" };
    const { db, fetch } = dbReturning({ open_cases: [appeal], identity_cases: [latest("approved")] });
    await expect(readMemberVerification(db, "profile", "member")).resolves.toEqual({
      shown: appeal,
      hasOpenCase: true,
      canRequest: false,
      canAppeal: false,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetch.mock.calls[0][0]));
    expect(url.searchParams.get("created_by")).toBe("eq.member");
    expect(url.searchParams.get("open_cases.requested_by")).toBe("eq.member");
    expect(url.searchParams.get("open_cases.status")).toBe("in.(requested,in_review,appealed)");
    expect(url.searchParams.get("open_cases.limit")).toBe("1");
    expect(url.searchParams.get("identity_cases.document_type")).toBe("eq.identity");
    expect(url.searchParams.get("identity_cases.order")).toBe("updated_at.desc,created_at.desc,id.desc");
    expect(url.searchParams.get("identity_cases.limit")).toBe("1");
  });

  it("offers an appeal, not a new request, after rejection", async () => {
    const rejected = latest("rejected");
    const { db } = dbReturning({ open_cases: [], identity_cases: [rejected] });
    await expect(readMemberVerification(db, "profile", "member")).resolves.toMatchObject({
      shown: rejected,
      canRequest: false,
      canAppeal: true,
    });
  });

  it.each(["approved", "withdrawn", "expired"])("allows a new review after %s", async (status) => {
    const decision = latest(status);
    const { db } = dbReturning({ open_cases: [], identity_cases: [decision] });
    await expect(readMemberVerification(db, "profile", "member")).resolves.toMatchObject({
      shown: decision,
      canRequest: true,
      canAppeal: false,
    });
  });

  it("does not mistake a failed or inaccessible read for no requests", async () => {
    const empty = dbReturning({ open_cases: [], identity_cases: [] }).db;
    const denied = dbReturning({ code: "42501", message: "Denied" }, 403).db;
    const missing = dbReturning(null).db;
    await expect(readMemberVerification(empty, "profile", "member")).resolves.toMatchObject({
      shown: null,
      canRequest: true,
    });
    await expect(readMemberVerification(denied, "profile", "member")).resolves.toBeNull();
    await expect(readMemberVerification(missing, "profile", "member")).resolves.toBeNull();
  });
});
