import { isIndiaMobile } from "@/lib/notify/phone";

const NAME_CAPTION: Record<string, string> = {
  subject_full_name: "full name",
  surname: "gharane or surname",
  date_of_birth: "date of birth",
  subject_mobile: "mobile number",
  height_cm: "height",
  profile_type: "bride or groom",
  creator_relationship: "who is creating this",
  family_consent: "family permission",
  mother_tongue: "mother tongue",
  marital_status: "marital status",
  native_country: "native country",
  native_state: "native state",
  native_city: "native city",
  current_country: "country of residence",
  current_state: "state of residence",
  current_city: "city of residence",
  qualification: "highest education",
  occupation: "occupation",
  religion_id: "religion",
  children_count: "number of children",
  community_id: "community",
};

function requiredNodes(scope: ParentNode) {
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
  return required;
}

function controlFilled(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  form: HTMLFormElement | null,
): boolean {
  if (el instanceof HTMLInputElement && el.type === "radio") {
    if (!form) return false;
    return [...form.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${el.name}"]`)].some((row) => row.checked);
  }
  if (el instanceof HTMLInputElement && el.type === "checkbox") return el.checked;
  const value = el.value.trim();
  if (!value) return false;
  if (el.name === "subject_mobile") return isIndiaMobile(value);
  const min = "minLength" in el ? Number(el.minLength) : 0;
  if (min > 0 && value.length < min) return false;
  return true;
}

function controlCaption(el: HTMLElement): string {
  const fromName = NAME_CAPTION[el.getAttribute("name") ?? ""];
  if (fromName) return fromName;
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria.toLowerCase();
  const label = el.closest(".field-3d")?.querySelector(".field-3d-label");
  if (label) {
    const copy = label.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".field-help, .field-star, .field-mark").forEach((node) => node.remove());
    const text = copy.textContent?.replace(/\s+/g, " ").trim();
    if (text) return text.toLowerCase();
  }
  const named = el.getAttribute("name")?.replace(/_/g, " ");
  return named || "this field";
}

export function firstRequiredReason(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
): string {
  if (el instanceof HTMLInputElement && el.type === "radio") return `Choose ${controlCaption(el)}.`;
  if (el instanceof HTMLInputElement && el.type === "checkbox") return `Tick ${controlCaption(el)}.`;
  if (el.name === "subject_mobile" && el.value.trim()) return "Enter a 10-digit mobile.";
  return `Fill ${controlCaption(el)}.`;
}

/** Whether starred/required controls in a form panel are filled enough to turn Next/Save green. */
export function requiredControlsReady(scope: ParentNode): {
  optional: boolean;
  ready: boolean;
  reason: string | null;
} {
  const required = requiredNodes(scope);
  if (required.length === 0) return { optional: true, ready: true, reason: null };
  const form = required[0].form;
  const gap = required.find((el) => !controlFilled(el, form));
  if (!gap) return { optional: false, ready: true, reason: null };
  return { optional: false, ready: false, reason: firstRequiredReason(gap) };
}
