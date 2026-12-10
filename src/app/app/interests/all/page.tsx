import { redirect } from "next/navigation";

/** Old View-all URL — Interests home now owns the Discover-like tabs. */
export default async function InterestsAllPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string" && value) next.set(key, value);
  }
  if (!next.has("s")) next.set("s", "received");
  redirect(`/app/interests?${next}`);
}
