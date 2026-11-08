import { CLUB_CREST } from "@/lib/clubCrests";

/** Club crest: the real crest (web/public/clubs) when we have one, otherwise
    initials on a colour hashed from the name, so a team always gets the same badge. */

const PALETTE = ["#C6F135", "#7B2CF5", "#FF6A3D", "#1D6BFF", "#E3122C", "#00B26B", "#F5B700", "#00C2D1", "#FF4FA3", "#F3F5EE"];
const DARK_TEXT = new Set(["#C6F135", "#F5B700", "#00C2D1", "#F3F5EE"]);

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(name: string) {
  // Strip accents (Mönchengladbach -> Monchengladbach) and punctuation.
  const words = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function TeamCrest({ name, className = "h-11 w-11 text-sm" }: { name: string; className?: string }) {
  const crest = CLUB_CREST[name];
  if (crest) {
    // Real crest on a white disc so it reads on blue, ink and white surfaces.
    return (
      <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-black/10 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={crest} alt="" decoding="async" draggable={false} className="block max-h-[76%] max-w-[76%] object-contain" />
      </span>
    );
  }
  const bg = PALETTE[hash(name) % PALETTE.length];
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-display uppercase leading-none ring-2 ring-black/10 ${className}`}
      style={{ background: bg, color: DARK_TEXT.has(bg) ? "#0C0F0A" : "#FFFFFF" }}
    >
      {initials(name)}
    </span>
  );
}
