import { InterestsView } from "@/app/app/interests/page";
import { SECTIONS } from "@/lib/match/likes-sections";
import { interestFeedback } from "../interest-feedback";

export default async function InterestsAllPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const only = SECTIONS.find((item) => item.id === query.s)?.id ?? "received";
  return <InterestsView only={only} feedback={interestFeedback(query)} />;
}
