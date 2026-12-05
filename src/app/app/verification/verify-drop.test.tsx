// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VerifyDrop } from "./verify-drop";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

class UploadRequest {
  static current: UploadRequest;
  status = 200;
  responseText = "";
  upload: { onprogress?: (event: ProgressEvent) => void } = {};
  onload?: () => void;
  open = vi.fn();
  send = vi.fn();
  abort = vi.fn();
  constructor() {
    UploadRequest.current = this;
  }
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

function chooseFile() {
  const chooser = screen.getByLabelText("Choose document");
  const file = new File(["photo"], "IMG.HEIC");
  fireEvent.change(chooser, { target: { files: [file] } });
  return chooser;
}

describe("verification document picker", () => {
  it("announces upload progress and does not report a non-JSON success response as received", () => {
    vi.stubGlobal("XMLHttpRequest", UploadRequest);
    render(<VerifyDrop caseId="case" uploaded={null} />);
    const chooser = chooseFile();
    const description = document.getElementById(chooser.getAttribute("aria-describedby")!);
    expect(description?.textContent).toContain("couldn’t check how many documents");
    expect(screen.getByRole("progressbar", { name: "Document upload" })).toBeTruthy();

    UploadRequest.current.responseText = "<html>Sign in</html>";
    act(() => UploadRequest.current.onload?.());
    expect(screen.getByRole("alert").textContent).toContain("The upload did not finish");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("announces success and closes the picker at the document limit without waiting for a refresh", () => {
    vi.stubGlobal("XMLHttpRequest", UploadRequest);
    render(<VerifyDrop caseId="case" uploaded={2} />);
    chooseFile();
    UploadRequest.current.responseText = JSON.stringify({ code: "ok" });
    act(() => UploadRequest.current.onload?.());
    expect(screen.getByRole("status").textContent).toContain("Document received");
    expect(screen.getByText("All 3 documents are in.")).toBeTruthy();
    expect(screen.queryByLabelText("Choose document")).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
