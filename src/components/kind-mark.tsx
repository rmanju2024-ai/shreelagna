function BrideMark() {
  return (
    <svg viewBox="0 0 80 96" aria-hidden>
      <path d="M14 94 C18 72 26 58 40 56 C54 58 62 72 66 94 Z" fill="currentColor" />
      <path d="M40 56 C33 66 30 78 29 94 H51 C50 78 47 66 40 56 Z" fill="#f8e7c4" />
      <path d="M22 70 C32 60 48 60 58 72" fill="none" stroke="#e8b23a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M30 58 H50 L52 68 H28 Z" fill="#7f1d1d" opacity="0.35" />
      <path d="M33 58 C36 52 44 52 47 58" fill="#f3c7a6" />
      <ellipse cx="40" cy="34" rx="12" ry="13.5" fill="#f3c7a6" />
      <path d="M29 33 C28 16 34 10 40 10 C47 10 52 16 51 33 C47 22 33 22 29 33 Z" fill="#3b2418" />
      <path d="M27 28 C20 36 18 48 24 54 C29 44 30 34 28 26 Z" fill="#3b2418" />
      <path d="M53 28 C60 36 62 48 56 54 C51 44 50 34 52 26 Z" fill="#3b2418" />
      <circle cx="40" cy="16" r="4.2" fill="#3b2418" />
      <circle cx="37.2" cy="15.2" r="1.3" fill="#f43f5e" />
      <circle cx="42.6" cy="16.4" r="1.1" fill="#fde68a" />
      <ellipse cx="35.4" cy="34" rx="1.7" ry="1.15" fill="#fff" />
      <ellipse cx="44.6" cy="34" rx="1.7" ry="1.15" fill="#fff" />
      <circle cx="35.7" cy="34.1" r="0.75" fill="#3b2418" />
      <circle cx="44.9" cy="34.1" r="0.75" fill="#3b2418" />
      <path d="M32.6 31.4 Q35.4 30 38 31.6" fill="none" stroke="#3b2418" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M42 31.6 Q44.6 30 47.4 31.4" fill="none" stroke="#3b2418" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M39.2 36.2 Q40 38.2 40.8 36.2" fill="none" stroke="#c4896a" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M36.4 40.4 Q40 42.4 43.6 40.4" fill="#c45b62" />
      <circle cx="40" cy="31.4" r="1.05" fill="#9f1239" />
      <path d="M32 46 C35 44 45 44 48 46" fill="none" stroke="#e8b23a" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="34.5" cy="46" r="0.7" fill="#e8b23a" />
      <circle cx="45.5" cy="46" r="0.7" fill="#e8b23a" />
    </svg>
  );
}

function GroomMark() {
  return (
    <svg viewBox="0 0 80 96" aria-hidden>
      <path d="M16 94 C20 70 28 56 40 54 C52 56 60 70 64 94 Z" fill="currentColor" />
      <path d="M33 56 H47 L49 94 H31 Z" fill="#fffaf2" />
      <path d="M38 56 H42 V94 H38 Z" fill="#e8b23a" opacity="0.85" />
      <path d="M28 56 C32 50 48 50 52 56 L50 62 H30 Z" fill="currentColor" />
      <path d="M34 54 C36 50 44 50 46 54" fill="#f3c7a6" />
      <ellipse cx="40" cy="34" rx="11.5" ry="13" fill="#f3c7a6" />
      <path d="M28 32 C27 18 33 13 40 13 C48 13 53 18 52 32 C47 22 33 22 28 32 Z" fill="#3b2418" />
      <path d="M26 28 C22 36 22 46 28 50 C30 40 31 32 28 26 Z" fill="#3b2418" />
      <path d="M54 28 C58 36 58 46 52 50 C50 40 49 32 52 26 Z" fill="#3b2418" />
      <path d="M30 22 C34 16 46 16 50 22 C46 18 34 18 30 22 Z" fill="#e8b23a" />
      <ellipse cx="35.5" cy="34" rx="1.6" ry="1.1" fill="#fff" />
      <ellipse cx="44.5" cy="34" rx="1.6" ry="1.1" fill="#fff" />
      <circle cx="35.8" cy="34.1" r="0.72" fill="#3b2418" />
      <circle cx="44.8" cy="34.1" r="0.72" fill="#3b2418" />
      <path d="M32.8 31.2 Q35.4 29.8 38 31.4" fill="none" stroke="#3b2418" strokeWidth="0.75" strokeLinecap="round" />
      <path d="M42 31.4 Q44.6 29.8 47.2 31.2" fill="none" stroke="#3b2418" strokeWidth="0.75" strokeLinecap="round" />
      <path d="M39.2 37 Q40 39 40.8 37" fill="none" stroke="#c4896a" strokeWidth="0.7" strokeLinecap="round" />
      <path d="M36.6 40.6 Q40 42.2 43.4 40.6" fill="none" stroke="#a15a48" strokeWidth="0.9" strokeLinecap="round" />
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
      {groom ? (
        <img src="/graphics/groom-rose.jpg" alt="" />
      ) : (
        <img src="/graphics/bride-rose.jpg" alt="" />
      )}
      <b>{label}</b>
    </span>
  );
}
