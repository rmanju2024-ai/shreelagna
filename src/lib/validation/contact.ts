import { z } from "zod";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/desk/contact-topics";

export type ContactField = "name" | "email" | "mobile" | "city" | "enquiry_type" | "message";
export type ContactErrors = Partial<Record<ContactField, string>>;

export const contactSchema = z.object({
  // Empty is allowed at parse time so signed-in submits can fall back to account name.
  name: z.string().trim().max(80),
  email: z.string().trim().pipe(z.union([z.string().email().max(120), z.literal("")])).optional(),
  mobile: z.string().trim().max(25).refine((value) =>
    !value || /^\+?[0-9 ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, "")),
  ).optional(),
  city: z.string().trim().max(80).optional(),
  enquiry_type: z.enum(["vadhu", "vara", ...(Object.keys(CONTACT_TOPICS) as ContactTopic[])]).optional(),
  message: z.string().trim().min(10).max(2000),
  company: z.string().optional(),
});

export type ContactInput = z.infer<typeof contactSchema>;

const FIELD_ERRORS: Record<ContactField, string> = {
  name: "Enter a name between 2 and 80 characters.",
  email: "Enter a valid email address.",
  mobile: "Enter a valid mobile number with 7 to 15 digits, including the country code if needed.",
  city: "Enter a city name of no more than 80 characters.",
  enquiry_type: "Choose a help topic from the list.",
  message: "Enter a message between 10 and 2,000 characters.",
};

export function parseContactForm(raw: Record<string, unknown>): {
  ok: true;
  data: ContactInput;
  spam: boolean;
} | { ok: false; error: string; fields: ContactErrors } {
  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: ContactErrors = {};
    for (const { path } of parsed.error.issues) {
      const field = path[0];
      if (typeof field === "string" && Object.hasOwn(FIELD_ERRORS, field)) {
        fields[field as ContactField] = FIELD_ERRORS[field as ContactField];
      }
    }
    return { ok: false, error: "Check the highlighted fields and try again.", fields };
  }
  if (parsed.data.company) {
    return { ok: true, data: parsed.data, spam: true };
  }
  return { ok: true, data: parsed.data, spam: false };
}
