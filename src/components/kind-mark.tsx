export function KindMark({
  type,
  kind,
  className,
}: {
  type?: string | null;
  kind?: string | null;
  className?: string;
}) {
  const groom = type === "vara" || (!type && /groom|vara/i.test(kind ?? ""));
  const label = groom ? "Groom" : "Bride";
  return (
    <span className={`kind-mark${groom ? " is-groom" : " is-bride"}${className ? ` ${className}` : ""}`} role="img" aria-label={label} title={label}>
      {groom ? (
        <img src="/graphics/groom-rose.jpg" alt="" />
      ) : (
        <img src="/graphics/bride-rose.jpg" alt="" />
      )}
      <b>{label}</b>
    </span>
  );
}
