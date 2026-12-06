import { redirect } from "next/navigation";

/** Media review lives on the Review queue as Status → Uploads. */
export default function DeskMediaPage() {
  redirect("/desk/profiles?status=uploads");
}
