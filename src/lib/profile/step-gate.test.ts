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
    expect(requiredControlsReady(root)).toEqual({ optional: true, ready: true, reason: null });
    root.remove();
  });

  it("ignores hidden and disabled required fields", () => {
    const root = form(`
      <input name="a" required type="hidden" value="" />
      <input name="b" required disabled value="" />
      <input data-select3d-signal="1" required value="" />
    `);
    expect(requiredControlsReady(root)).toEqual({ optional: true, ready: true, reason: null });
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
    expect(requiredControlsReady(root).reason).toBe("Fill job.");
    root.querySelector("select")!.value = "Engineer";
    expect(requiredControlsReady(root).ready).toBe(true);
    expect(requiredControlsReady(root).reason).toBe(null);
    root.remove();
  });

  it("rejects an 8-digit or 11-digit mobile", () => {
    const root = form(`<input name="subject_mobile" required value="98765432" />`);
    expect(requiredControlsReady(root).ready).toBe(false);
    expect(requiredControlsReady(root).reason).toBe("Enter a 10-digit mobile.");
    root.querySelector("input")!.value = "98765432101";
    expect(requiredControlsReady(root).ready).toBe(false);
    root.querySelector("input")!.value = "9876543210";
    expect(requiredControlsReady(root).ready).toBe(true);
    expect(requiredControlsReady(root).reason).toBe(null);
    root.remove();
  });

  it("accepts 0 as a filled required select", () => {
    const root = form(`<select name="kids" required><option value="0">0</option></select>`);
    root.querySelector("select")!.value = "0";
    expect(requiredControlsReady(root).ready).toBe(true);
    root.remove();
  });

  it("names a labelled birth-day select instead of a generic field", () => {
    const root = form(`<select required aria-label="Birth day"><option value=""></option><option value="1">1</option></select>`);
    expect(requiredControlsReady(root).reason).toBe("Fill birth day.");
    root.remove();
  });

  it("asks for native city by the field name, not a generic city", () => {
    const root = form(`<select name="native_city" required><option value=""></option><option value="Anekal">Anekal</option></select>`);
    expect(requiredControlsReady(root).reason).toBe("Fill native city.");
    root.querySelector("select")!.value = "Anekal";
    expect(requiredControlsReady(root).ready).toBe(true);
    root.remove();
  });

  it("names the first empty required field only", () => {
    const root = form(`
      <div class="field-3d"><span class="field-3d-label">Date of birth<span class="field-star">*</span></span>
        <input name="date_of_birth" required value="" />
      </div>
      <input name="height_cm" required value="" />
    `);
    expect(requiredControlsReady(root).reason).toBe("Fill date of birth.");
    root.querySelector("input")!.value = "1998-01-01";
    expect(requiredControlsReady(root).reason).toBe("Fill height.");
    root.remove();
  });
});
