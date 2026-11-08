# Matchday Fate — brand trailer

## Film
- **One sentence:** Every fixture has a fate, and Matchday Fate calls it honestly — from 23 pre-match signals, never from betting odds.
- **Audience:** football fans who'd share a smart prediction; people who distrust tipster hype.
- **Duration:** 30 s · 30 fps · 900 frames.
- **Formats:** 16:9 (1920×1080) master; 9:16 (1080×1920) as its own composition, not a crop.

## Real assets (only these; nothing invented)
- Wordmark: two pills, white "MATCHDAY" + lime "FATE" (from the site nav).
- League logos: `web/public/logos/*.svg` (official, sponsor-free).
- Club crests: `web/public/clubs/*` (from Wikipedia infoboxes).
- Fonts: Archivo variable (poster), Inter Tight, IBM Plex Mono — `web/src/fonts`.
- Data, pulled from the running model on 2026-11-04:
  - Arsenal v Chelsea: home 62.8% / draw 22.0% / away 15.2%, most likely 2–0, call: Arsenal win.
  - This week's strongest calls: PSG v Troyes 82%, Dortmund v Elversberg 75%, Roma v Sassuolo 74%,
    Arsenal v Hull 74%, Mainz v Bayern (Bayern) 69%, Stuttgart v Werder Bremen 67%.
  - 48 matches this week; season record 53.5% across 297 calls; calls ≥70% came true 85%.
  - Premier League: 10 ties this week.

## Visual rules
- Keep: royal-blue grid poster, lime as the single accent, heavy wide poster type, the logo morph.
- Avoid: centred title on a gradient, everything fading in, a whoosh on every cut, invented UI or numbers.
- Never show odds, never imply betting advice.

## Deliverables
16:9 + 9:16 MP4 with synthesized score, poster frames, contact sheets, source (`src/`), render commands.
