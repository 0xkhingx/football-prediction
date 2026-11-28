import { ImageResponse } from "next/og";
import { API_BASE } from "@/lib/constants";

export const runtime = "edge";

const ROYAL = "#1B3FE4";
const LIME = "#C6F135";
const INK = "#0C0F0A";

// Sofia Sans Extra Condensed Black (SIL OFL), static TTF: the renderer can't read our WOFF2 files.
const poster = fetch(new URL("./SofiaSansExtraCondensed-Black.ttf", import.meta.url)).then((r) => r.arrayBuffer());
const P = "Sofia Sans Extra Condensed";

/** Share card (1200×630): the site's royal-blue poster, the call in words. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clip = (s: string | null, fallback: string) => (s ?? fallback).slice(0, 26);
  const home = clip(searchParams.get("home"), "Arsenal");
  const away = clip(searchParams.get("away"), "Chelsea");

  let callText = "";
  let conf = "";
  let score = "";
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${API_BASE}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ home, away, date: searchParams.get("date") ?? undefined }),
      signal: ctl.signal,
    });
    clearTimeout(timer);
    if (r.ok) {
      const b = await r.json();
      const who = b.prediction === "H" ? `${b.home ?? home} win` : b.prediction === "A" ? `${b.away ?? away} win` : "Draw";
      callText = b.call === false ? "Too close to call" : who;
      conf = typeof b.confidence === "number" ? `${Math.round(b.confidence * 100)}%` : "";
      if (b.scoreline?.shown) score = `${b.scoreline.h}–${b.scoreline.a}`;
    }
  } catch {
    /* card still renders with the matchup alone */
  }

  const fontData = await poster;
  const title = `${home} v ${away}`;
  const titleSize = title.length > 28 ? 66 : title.length > 20 ? 84 : 104;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          backgroundColor: ROYAL,
          color: "white",
          position: "relative",
        }}
      >
        {/* the poster grid, drawn as lines (the renderer can't do gradient grids) */}
        {Array.from({ length: 22 }, (_, i) => (
          <div key={`v${i}`} style={{ position: "absolute", top: 0, bottom: 0, left: i * 56, width: 1, background: "rgba(255,255,255,0.08)" }} />
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <div key={`h${i}`} style={{ position: "absolute", left: 0, right: 0, top: i * 56, height: 1, background: "rgba(255,255,255,0.08)" }} />
        ))}
        {/* wordmark: two pills, like the site nav */}
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ display: "flex", background: "white", color: ROYAL, borderRadius: 999, padding: "10px 22px", fontSize: 26, fontFamily: P }}>
            MATCHDAY
          </div>
          <div style={{ display: "flex", background: LIME, color: INK, borderRadius: 999, padding: "10px 22px", fontSize: 26, fontWeight: 900, marginLeft: -6 }}>
            FATE
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: titleSize, fontFamily: P, letterSpacing: -2, lineHeight: 1 }}>{title}</div>
          {callText ? (
            <div style={{ display: "flex", alignItems: "center", marginTop: 36 }}>
              <div style={{ display: "flex", background: LIME, color: INK, borderRadius: 999, padding: "14px 30px", fontSize: 40, fontFamily: P }}>
                {callText}
                {conf && callText !== "Too close to call" ? `, ${conf}` : ""}
              </div>
              {score ? (
                <div style={{ display: "flex", marginLeft: 28, fontSize: 34, color: "rgba(255,255,255,0.9)" }}>Most likely score {score}</div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", fontSize: 24, color: "rgba(255,255,255,0.85)" }}>
          A fair-play model with no betting odds. Not betting advice.
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: P, data: fontData, weight: 400, style: "normal" }],
      headers: { "Cache-Control": "public, max-age=86400" },
    },
  );
}
