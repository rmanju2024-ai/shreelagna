import { SITE_TAGLINE } from "@/lib/brand";

export function BrandMotto({
  as: Tag = "p",
}: {
  as?: "p" | "h1";
}) {
  return (
    <Tag className="brand-motto" aria-label={SITE_TAGLINE}>
      <span>{SITE_TAGLINE}</span>
      <i className="brand-motto-rule" aria-hidden />
    </Tag>
  );
}
