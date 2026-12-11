/** Count peer messages that still need a read stamp (profile peek badge). */
export function peekChatUnreadCount<T extends { sender_profile_id: string; read_at?: string | null }>(
  notes: T[],
  myProfileId: string | null | undefined,
): number {
  if (!myProfileId) return 0;
  return notes.filter((note) => note.sender_profile_id !== myProfileId && !note.read_at).length;
}
