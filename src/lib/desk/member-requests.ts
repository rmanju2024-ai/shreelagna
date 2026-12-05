import type { MemberSupportRequest } from "@/lib/desk/tickets";

type TicketClient = {
  rpc(
    name: "list_my_support_requests",
    args: { p_include_replies: boolean },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/** Use the signed-in client: the database derives ownership from auth.uid(). */
export async function loadMemberSupportRequests(
  db: TicketClient,
  includeReplies = true,
): Promise<MemberSupportRequest[]> {
  const { data, error } = await db.rpc("list_my_support_requests", { p_include_replies: includeReplies });
  if (error) throw new Error(error.message);
  return (data ?? []) as MemberSupportRequest[];
}
