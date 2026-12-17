/** Untyped table access for helpers that run against any Supabase client. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LooseDb = { from: (table: string) => any };
