import { uploadVerificationEvidence } from "@/app/app/verification/actions";

export async function POST(request: Request) {
  const form = await request.formData();
  const code = await uploadVerificationEvidence(form, { redirect: false });
  const ok = code === "ok";
  return Response.json({ ok, code }, { status: ok ? 200 : 400 });
}
