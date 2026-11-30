import Link from "next/link";

export const PROFILE_FINISH_LINE = "Finish your profile now. Interest and chat stay closed until it is live.";

export function ownerGateLine(input: { mobile?: boolean; details?: boolean; held?: boolean }): string | null {
  if (!input.mobile && !input.details && !input.held) return null;
  return PROFILE_FINISH_LINE;
}

export function OwnerGate({ line, href }: { line: string | null; href: string }) {
  if (!line) return null;
  return (
    <p className="owner-gate" role="status">
      <span>{line}</span>
      <Link href={href}>Finish now</Link>
    </p>
  );
}
