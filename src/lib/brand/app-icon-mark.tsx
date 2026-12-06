/** Launcher icon and install splash. Heart logo, never the letters MC.
 *  The 512 splash keeps the heart, name, and tagline inside the center
 *  circle Android shows on open, so it matches the homepage lockup.
 *  Maskable icons keep the heart inside the Android safe zone (~40% inset).
 */
export function AppIconMark({ size, maskable = false }: { size: number; maskable?: boolean }) {
  const splash = !maskable && size >= 512;
  const heart = Math.round(size * (maskable ? 0.42 : splash ? 0.46 : 0.62));
  const name = Math.round(size * 0.086);
  const tld = Math.round(size * 0.064);
  const line = Math.round(size * 0.048);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fffaf2",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: maskable ? "70%" : splash ? "94%" : "70%",
        }}
      >
        <svg width={heart} height={Math.round(heart * 0.94)} viewBox="0 0 72 68">
          <path d="M36 60 C22 52 6 40 4 24 3 13 11 5 20 5 26 5 31 9 36 16" fill="#8c1c2c" />
          <path d="M36 60 C50 52 66 40 68 24 69 13 61 5 52 5 46 5 41 9 36 16" fill="#e8b23a" />
        </svg>
        {splash ? (
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              marginTop: Math.round(size * 0.03),
              fontSize: name,
              fontFamily: "Playfair",
              fontWeight: 600,
            }}
          >
            <span style={{ color: "#6f1d1b" }}>Marriage</span>
            <span style={{ color: "#c47a22", marginLeft: Math.round(name * 0.22) }}>Connect</span>
            <span
              style={{
                display: "flex",
                marginLeft: Math.round(name * 0.28),
                padding: `${Math.round(tld * 0.12)}px ${Math.round(tld * 0.42)}px`,
                borderRadius: 999,
                background: "#2f9a44",
                color: "#f4fff4",
                fontSize: tld,
                fontWeight: 700,
              }}
            >
              .in
            </span>
          </div>
        ) : null}
        {splash ? (
          <div
            style={{
              display: "flex",
              marginTop: Math.round(size * 0.035),
              padding: `${Math.round(line * 0.35)}px ${Math.round(line * 0.9)}px`,
              borderRadius: 999,
              color: "#6f1d1b",
              fontSize: line,
              fontFamily: "Playfair",
              fontStyle: "italic",
              fontWeight: 700,
              background: "#f4e4c8",
              border: "1px solid #c9ae82",
            }}
          >
            Love begins here
          </div>
        ) : null}
      </div>
    </div>
  );
}
