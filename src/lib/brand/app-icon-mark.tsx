/** Launcher icon and install splash. Heart logo, never the letters MC.
 *  The 512 splash keeps the heart, name, and tagline inside the center
 *  circle Android shows on open, so it matches the homepage lockup.
 */
export function AppIconMark({ size }: { size: number }) {
  const splash = size >= 512;
  const heart = Math.round(size * (splash ? 0.28 : 0.62));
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
          width: splash ? "58%" : "70%",
        }}
      >
        <svg width={heart} height={Math.round(heart * 0.94)} viewBox="0 0 72 68">
          <path d="M36 60 C22 52 6 40 4 24 3 13 11 5 20 5 26 5 31 9 36 16" fill="#a02030" />
          <path d="M36 60 C50 52 66 40 68 24 69 13 61 5 52 5 46 5 41 9 36 16" fill="#e8b23a" />
        </svg>
        {splash ? (
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              marginTop: 10,
              color: "#6f1d1b",
              fontSize: 26,
              fontFamily: "Playfair",
            }}
          >
            <span>Marriage Connect</span>
            <span
              style={{
                display: "flex",
                marginLeft: 8,
                padding: "2px 10px 4px",
                borderRadius: 999,
                background: "#1f8a32",
                color: "#fff",
                fontSize: 20,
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
              marginTop: 12,
              padding: "6px 16px",
              borderRadius: 999,
              color: "#6f1d1b",
              fontSize: 16,
              fontFamily: "Playfair",
              fontStyle: "italic",
              background: "#f6e7cf",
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
