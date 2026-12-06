import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  readCase: vi.fn(),
  moveCase: vi.fn(),
  list: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuth: async () => ({
    user: { id: "member" },
    supabase: {
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: mocks.readCase }) }) }) }),
    },
  }),
  ensureAppUser: async () => ({ id: "member", role: "member" }),
}));

vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/verification/evidence", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/verification/evidence")>(),
  evidenceStore: async () => ({
    from: () => ({
      update: () => ({ eq: () => ({ eq: () => ({ eq: () => ({ select: () => ({ maybeSingle: mocks.moveCase }) }) }) }) }),
    }),
    storage: { from: () => ({ list: mocks.list, upload: mocks.upload, remove: mocks.remove }) },
  }),
}));

function uploadRequest() {
  const form = new FormData();
  form.set("case_id", "case");
  form.set("file", new File(["photo"], "IMG.HEIC"));
  return new Request("https://verification.test/app/verification/upload", { method: "POST", body: form });
}

function caseWithStatus(status: string) {
  return { data: { id: "case", profile_id: "profile", status }, error: null };
}

describe("verification uploads", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.readCase.mockResolvedValue(caseWithStatus("requested"));
    mocks.moveCase.mockResolvedValue({ data: { status: "in_review" }, error: null });
    mocks.list.mockResolvedValue({ data: [{ name: ".emptyFolderPlaceholder" }], error: null });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
  });

  it("normalizes the mobile mime type and reports a confirmed review transition", async () => {
    const response = await POST(uploadRequest());
    expect(await response.json()).toEqual({ ok: true, code: "ok" });
    expect(mocks.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^profile\/case\/.+\.heic$/),
      expect.any(Buffer),
      { contentType: "image/heic", upsert: false },
    );
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ metadata: { status: "in_review" } }));
  });

  it("does not upload or move the case when it cannot read the document count", async () => {
    mocks.list.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    const response = await POST(uploadRequest());
    expect(response.status).toBe(503);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.moveCase).not.toHaveBeenCalled();
  });

  it("removes the just-uploaded file when a withdrawal wins the race", async () => {
    mocks.readCase.mockResolvedValueOnce(caseWithStatus("requested")).mockResolvedValueOnce(caseWithStatus("withdrawn"));
    mocks.moveCase.mockResolvedValue({ data: null, error: null });
    const response = await POST(uploadRequest());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, code: "closed" });
    expect(mocks.remove).toHaveBeenCalledWith([mocks.upload.mock.calls[0][0]]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("reports a failed status write without leaving an untracked upload", async () => {
    mocks.moveCase.mockResolvedValue({ data: null, error: { message: "Failed to update" } });
    const response = await POST(uploadRequest());
    expect(response.status).toBe(503);
    expect(mocks.remove).toHaveBeenCalledWith([mocks.upload.mock.calls[0][0]]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("keeps the appealed status when adding another document", async () => {
    mocks.readCase.mockResolvedValue(caseWithStatus("appealed"));
    mocks.moveCase.mockResolvedValue({ data: null, error: null });
    const response = await POST(uploadRequest());
    expect(response.ok).toBe(true);
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ metadata: { status: "appealed" } }));
  });

  it("returns cloud when the picked file has no local bytes (Drive stub)", async () => {
    const form = new FormData();
    form.set("case_id", "case");
    form.set("file", new File([], "aadhaar.pdf", { type: "application/pdf" }));
    const response = await POST(new Request("https://verification.test/app/verification/upload", {
      method: "POST",
      body: form,
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, code: "cloud" });
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
