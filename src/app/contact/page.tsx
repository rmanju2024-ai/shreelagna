import { getAuth } from "@/lib/auth/session";
import { redirect } from "next/navigation";

/**
 * /contact is now part of the combined About & Help page.
 * Signed-in members land on the in-app Help hub (same shell as Account).
 */
export default async function ContactPage() {
  const { user } = await getAuth();
  redirect(user ? "/app/help?tab=help" : "/about?tab=help");
}
