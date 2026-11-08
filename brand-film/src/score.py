"""Synthesized score for the trailer, on the same frame grid as the picture.

120 BPM at 30 fps -> 1 beat = 15 frames (0.5 s), 1 bar = 60 frames.
Every cue below is a frame number from shotlist.md, so picture and sound share
one timeline. Deterministic (seeded noise). Writes 48 kHz stereo WAV.

    python score.py out/score.wav
"""
import sys
import wave

import numpy as np

SR = 48_000
FPS = 30
N_FRAMES = 900
DUR = N_FRAMES / FPS + 1.2  # tail for the final chord to ring out
T = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(T)
R = np.zeros(T)


def at(frame: float) -> int:
    return int(round(frame / FPS * SR))


def env(n, a=0.002, d=0.25, curve=4.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * t / d)
    return e


def add(sig, frame, gain=1.0, pan=0.0):
    i = at(frame)
    j = min(T, i + len(sig))
    if j <= i:
        return
    s = sig[: j - i] * gain
    L[i:j] += s * np.sqrt(0.5 * (1 - pan))
    R[i:j] += s * np.sqrt(0.5 * (1 + pan))


def kick(n=0.42):
    t = np.arange(int(SR * n)) / SR
    f = 48 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env(len(t), 0.001, 0.32, 5) * 1.0


def hat(n=0.06):
    x = rng.standard_normal(int(SR * n))
    x = np.diff(x, prepend=0)  # crude high-pass
    return x * env(len(x), 0.0005, 0.04, 6) * 0.18


def impact(n=1.2, low=42):
    t = np.arange(int(SR * n)) / SR
    body = np.sin(2 * np.pi * (low + 70 * np.exp(-t * 9)) * t) * np.exp(-t * 3.2)
    noise = rng.standard_normal(len(t)) * np.exp(-t * 18) * 0.5
    return (body * 0.9 + noise) * env(len(t), 0.001, 1.0, 1.2)


def tick(freq=1800, n=0.05):
    t = np.arange(int(SR * n)) / SR
    return np.sin(2 * np.pi * freq * t) * env(len(t), 0.0005, 0.03, 6) * 0.25


def whoosh(n=0.45, rising=False):
    t = np.arange(int(SR * n)) / SR
    x = rng.standard_normal(len(t))
    k = int(SR * 0.004)
    x = np.convolve(x, np.ones(k) / k, mode="same")  # soften
    shape = np.sin(np.pi * t / n) ** 2
    if rising:
        shape = (t / n) ** 2
    return x * shape * 0.35


def pad(freqs, n, gain=0.08, attack=0.6, release=1.0):
    t = np.arange(int(SR * n)) / SR
    x = sum(np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2.003 * f * t) for f in freqs)
    a = np.minimum(1, t / attack)
    r = np.minimum(1, (n - t) / release)
    return x * a * np.clip(r, 0, 1) * gain / len(freqs)


def bass(freq, n):
    t = np.arange(int(SR * n)) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * 2 * freq * t)
    return x * env(len(t), 0.004, n, 2.5) * 0.32


# chords: A minor -> F -> C -> G, one per bar (60 frames)
CHORDS = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (196.0, 261.63, 329.63), (196.0, 246.94, 293.66)]
ROOTS = [55.0, 43.65, 65.41, 49.0]

# ——— music bed: bars from frame 60 to 690 (drops out for S6), returns at 780 ———
for bar_start in range(60, 690, 60):
    k = ((bar_start - 60) // 60) % 4
    add(pad(CHORDS[k], 60 / FPS + 0.3), bar_start, gain=1.0)
    for beat in range(4):
        fr = bar_start + beat * 15
        if fr >= 690:
            break
        add(kick(), fr, gain=0.9)
        add(bass(ROOTS[k], 0.42), fr, gain=1.0)
        add(hat(), fr + 7.5, gain=1.0, pan=0.3)

# ——— S1 hook: three slams on 15 / 30 / 45 ———
for fr in (15, 30, 45):
    add(impact(0.9), fr, gain=0.75)
add(whoosh(0.4), 78, gain=0.8)

# ——— S2 problem: ticks on WIN / DRAW / LOSS ———
for fr, f0 in ((150, 1500), (165, 1700), (180, 2000)):
    add(tick(f0, 0.08), fr, gain=1.4)

# ——— S3 leagues: soft riser into the dock hit at 300 ———
add(whoosh(1.27, rising=True), 262, gain=0.5)
add(impact(0.7, low=60), 300, gain=0.45)

# ——— S4 proof: rising tone under the ring fill, stamp hit on 480 ———
t = np.arange(int(SR * 1.5)) / SR
rise = np.sin(2 * np.pi * (330 + 330 * (t / 1.5) ** 2) * t) * (t / 1.5) * 0.05
add(rise, 400)
add(impact(0.8, low=70), 480, gain=0.6)

# ——— S5 top calls: one soft tick per ranked row ———
for i in range(6):
    add(tick(1300 + i * 120, 0.05), 552 + i * 6, gain=0.7)

# ——— S6 honesty: music out at 690; room tone only ———
room = rng.standard_normal(int(SR * 3)) * 0.004
add(np.convolve(room, np.ones(64) / 64, mode="same"), 690)

# ——— S7 close: the wordmark hit on 792, A-major resolution ringing to the end ———
add(impact(1.6, low=38), 792, gain=1.0)
add(whoosh(0.45), 780, gain=0.6)
add(pad((220.0, 277.18, 329.63, 440.0), (899 - 792) / FPS + 1.1, gain=0.16, attack=0.05, release=1.4), 792)
add(bass(55.0, 4.0), 792, gain=1.0)

# ——— master: gentle soft-clip + normalise to -1 dBFS ———
mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 1.1)
mix /= np.max(np.abs(mix)) / 0.89
pcm = (mix * 32767).astype("<i2")
out = sys.argv[1] if len(sys.argv) > 1 else "score.wav"
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"wrote {out}: {DUR:.2f}s, peak -1 dBFS, cues on frames 15,30,45,150,165,180,300,480,690(drop),792")
