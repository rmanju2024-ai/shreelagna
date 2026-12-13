import { isIndiaMobile } from "@/lib/notify/phone";

/** Whether starred/required controls in a form panel are filled enough to turn Next/Save green. */
export function requiredControlsReady(scope: ParentNode): { optional: boolean; ready: boolean } {
  const nodes = [
    ...scope.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      "input[required], select[required], textarea[required]",
    ),
  ].filter((el) => {
    if (el.disabled) return false;
    if (el instanceof HTMLInputElement && (el.type === "hidden" || el.dataset.select3dSignal === "1")) return false;
    return true;
  });
  const seenRadio = new Set<string>();
  const required: typeof nodes = [];
  for (const el of nodes) {
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (seenRadio.has(el.name)) continue;
      seenRadio.add(el.name);
    }
    required.push(el);
  }
  if (required.length === 0) return { optional: true, ready: true };
  const form = required[0].form;
  const ready = required.every((el) => {
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (!form) return false;
      return [...form.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${el.name}"]`)].some(
        (row) => row.checked,
      );
    }
    if (el instanceof HTMLInputElement && el.type === "checkbox") return el.checked;
    const value = el.value.trim();
    if (!value) return false;
    if (el.name === "subject_mobile") return isIndiaMobile(value);
    const min = "minLength" in el ? Number(el.minLength) : 0;
    if (min > 0 && value.length < min) return false;
    return true;
  });
  return { optional: false, ready };
}
