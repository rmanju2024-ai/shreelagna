import { BackLink } from "@/components/back-link";
import { btnClose } from "@/lib/ui/classes";

/** Close an Account hub child and return to Account (or history when possible). */
export function BackToAccount({ align = "wide" }: { align?: "wide" | "profile" }) {
  return (
    <nav className={`back-to-account${align === "profile" ? " is-profile" : ""}`} aria-label="Close">
      <BackLink fallback="/app/account" className={btnClose}>Close</BackLink>
    </nav>
  );
}

/** Close amend-profile and return to the house view (never walk section/save history). */
export function BackToMyProfile({ href }: { href: string }) {
  return (
    <nav className="back-to-account is-profile" aria-label="Close">
      <BackLink fallback={href} preferFallback className={btnClose}>
        Close
      </BackLink>
    </nav>
  );
}
