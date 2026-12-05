import { uploadVerificationEvidence } from "@/app/app/verification/actions";

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ ok: false, code: "size" }, { status: 413 });
  }
  const code = await uploadVerificationEvidence(form, { redirect: false });
  const ok = code === "ok";
  const status = ok ? 200 : code === "auth" ? 401 : code === "size" ? 413 : 400;
  return Response.json({ ok, code }, { status });
}
