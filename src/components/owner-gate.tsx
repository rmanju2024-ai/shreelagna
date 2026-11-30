import Link from "next/link";

export function ownerGateLine(input: { mobile?: boolean; details?: boolean }): string | null {
  const gaps = [
    input.mobile ? "verify your mobile" : null,
    input.details ? "finish the required details" : null,
  ].filter(Boolean);
  if (!gaps.length) return null;
  const need = gaps.join(" and ");
  return `Please ${need}. Until then you cannot send interest or chat.`;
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
