function BrideMark() {
  return (
    <svg viewBox="0 0 80 96" aria-hidden>
      <path d="M18 92 C22 70 30 58 40 56 C50 58 58 70 62 92 Z" fill="currentColor" />
      <path d="M40 54 C34 62 30 74 28 92 H52 C50 74 46 62 40 54 Z" fill="#f6d7a8" opacity="0.9" />
      <path d="M26 64 C34 58 46 58 54 66" fill="none" stroke="#fde68a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M22 48 C24 40 32 36 40 36 C48 36 56 40 58 48 C54 44 46 42 40 42 C34 42 26 44 22 48 Z" fill="#f3c7a6" />
      <ellipse cx="40" cy="30" rx="11" ry="12" fill="#f3c7a6" />
      <path d="M28 28 C26 14 34 8 40 8 C46 8 54 14 52 28 C48 18 32 18 28 28 Z" fill="#3b2418" />
      <path d="M27 24 C22 30 20 42 24 48 C28 40 30 32 28 24 Z" fill="#3b2418" />
      <path d="M53 24 C58 30 60 42 56 48 C52 40 50 32 52 24 Z" fill="#3b2418" />
      <circle cx="40" cy="18" r="3.2" fill="#9f1239" />
      <circle cx="36" cy="30" r="1.1" fill="#3b2418" />
      <circle cx="44" cy="30" r="1.1" fill="#3b2418" />
      <path d="M37 34.5 Q40 36.2 43 34.5" fill="none" stroke="#a15a48" strokeWidth="0.8" strokeLinecap="round" />
      <circle cx="40" cy="27.2" r="1.15" fill="#9f1239" />
      <path d="M34 40 C36 38 44 38 46 40" fill="none" stroke="#e8b23a" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function GroomMark() {
  return (
    <svg viewBox="0 0 80 96" aria-hidden>
      <path d="M16 92 C20 68 30 56 40 54 C50 56 60 68 64 92 Z" fill="currentColor" />
      <path d="M34 58 H46 L48 92 H32 Z" fill="#fff7ea" />
      <path d="M40 58 V90" stroke="currentColor" strokeWidth="1.2" opacity="0.55" />
      <path d="M24 50 C28 44 34 42 40 42 C46 42 52 44 56 50 C52 46 46 45 40 45 C34 45 28 46 24 50 Z" fill="#f3c7a6" />
      <ellipse cx="40" cy="32" rx="11" ry="12.2" fill="#f3c7a6" />
      <path d="M28 30 C27 16 33 12 40 12 C48 12 53 17 52 30 C48 22 32 22 28 30 Z" fill="#3b2418" />
      <path d="M26 26 C24 34 25 42 29 46 C30 36 30 30 28 24 Z" fill="#3b2418" />
      <path d="M54 26 C56 34 55 42 51 46 C50 36 50 30 52 24 Z" fill="#3b2418" />
      <circle cx="36" cy="32" r="1.1" fill="#3b2418" />
      <circle cx="44" cy="32" r="1.1" fill="#3b2418" />
      <path d="M37.2 36.4 Q40 37.8 42.8 36.4" fill="none" stroke="#a15a48" strokeWidth="0.8" strokeLinecap="round" />
      <path d="M33 29 Q36 27.6 38.2 29" fill="none" stroke="#3b2418" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M41.8 29 Q44 27.6 47 29" fill="none" stroke="#3b2418" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M52 20 L60 12 L56 24 Z" fill="#e8b23a" />
    </svg>
  );
}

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
      {groom ? <GroomMark /> : <BrideMark />}
      <b>{label}</b>
    </span>
  );
}
