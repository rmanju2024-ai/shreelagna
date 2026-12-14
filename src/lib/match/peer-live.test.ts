import { beforeEach, describe, expect, it } from "vitest";
import {
  isPeerBlocked,
  mergePeerThread,
  rememberPeerBlocked,
  rememberPeerThread,
  readPeerThread,
} from "./peer-live";

describe("peer live session memory", () => {
  beforeEach(() => {
    rememberPeerThread("a", "none");
    rememberPeerThread("b", "none");
    // blocked set has no clear helper — overwrite via remember then check isolation
  });

  it("remembers a sent request across remounts", () => {
    rememberPeerThread("peer-1", "sent");
    expect(readPeerThread("peer-1")).toBe("sent");
    expect(mergePeerThread("none", readPeerThread("peer-1"))).toBe("sent");
  });

  it("lets a fresher server thread win", () => {
    rememberPeerThread("peer-2", "sent");
    expect(mergePeerThread("accepted", "sent")).toBe("accepted");
    expect(mergePeerThread("closed", "sent")).toBe("closed");
    expect(mergePeerThread("received", "sent")).toBe("received");
  });

  it("clears remembered thread back to none", () => {
    rememberPeerThread("peer-3", "sent");
    rememberPeerThread("peer-3", "none");
    expect(readPeerThread("peer-3")).toBeNull();
    expect(mergePeerThread("none", null)).toBe("none");
  });

  it("marks a blocked peer so Discover can hide stale peeks", () => {
    rememberPeerThread("peer-4", "sent");
    rememberPeerBlocked("peer-4");
    expect(isPeerBlocked("peer-4")).toBe(true);
    expect(readPeerThread("peer-4")).toBeNull();
  });

  it("does not reuse another house profile's Connected state on the same peer", () => {
    rememberPeerThread("jagadeep", "accepted", "older-sibling");
    expect(readPeerThread("jagadeep", "older-sibling")).toBe("accepted");
    expect(readPeerThread("jagadeep", "smart")).toBeNull();
    expect(mergePeerThread("none", readPeerThread("jagadeep", "smart"))).toBe("none");
  });
});
