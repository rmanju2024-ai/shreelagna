// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { requiredControlsReady } from "./step-gate";

function form(html: string) {
  const root = document.createElement("form");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

describe("requiredControlsReady", () => {
  it("treats a panel with no required fields as optional", () => {
    const root = form(`<input name="note" />`);
    expect(requiredControlsReady(root)).toEqual({ optional: true, ready: true });
    root.remove();
  });

  it("ignores hidden and disabled required fields", () => {
    const root = form(`
      <input name="a" required type="hidden" value="" />
      <input name="b" required disabled value="" />
      <input data-select3d-signal="1" required value="" />
    `);
    expect(requiredControlsReady(root)).toEqual({ optional: true, ready: true });
    root.remove();
  });

  it("stays unready until a required select has a real value", () => {
    const root = form(`
      <select name="job" required>
        <option value=""></option>
        <option value="Engineer">Engineer</option>
      </select>
    `);
    expect(requiredControlsReady(root).ready).toBe(false);
    root.querySelector("select")!.value = "Engineer";
    expect(requiredControlsReady(root).ready).toBe(true);
    root.remove();
  });

  it("rejects an 8-digit or 11-digit mobile", () => {
    const root = form(`<input name="subject_mobile" required value="98765432" />`);
    expect(requiredControlsReady(root).ready).toBe(false);
    root.querySelector("input")!.value = "98765432101";
    expect(requiredControlsReady(root).ready).toBe(false);
    root.querySelector("input")!.value = "9876543210";
    expect(requiredControlsReady(root).ready).toBe(true);
    root.remove();
  });

  it("accepts 0 as a filled required select", () => {
    const root = form(`<select name="kids" required><option value="0">0</option></select>`);
    root.querySelector("select")!.value = "0";
    expect(requiredControlsReady(root).ready).toBe(true);
    root.remove();
  });
});
