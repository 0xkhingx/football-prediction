# Matchday Fate — brand trailer

Built with the `motion-studio` skill. See `brief.md` and `shotlist.md`.

## Render
```
# Chrome must be running headless with CDP on 9555 and file access allowed:
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
  --allow-file-access-from-files --remote-debugging-port=9555 --user-data-dir=<tmp>
node src/render.mjs 16x9 frames-16x9 all          # or a frame list: "300,480,792"
node src/render.mjs 9x16 frames-9x16 all
../.venv/Scripts/python src/score.py out/score.wav
ffmpeg -framerate 30 -i frames-16x9/f%04d.png -i out/score.wav -map 0:v -map 1:a \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 256k -shortest \
  -movflags +faststart out/matchday-fate-trailer-16x9.mp4
```
Frames are deterministic: `window.renderFrame(f)` sets the exact state of frame f,
so a fix re-renders only the affected frame range.
