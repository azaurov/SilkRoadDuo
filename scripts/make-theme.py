#!/usr/bin/env python3
"""Writes assets/theme.mp3, the app's background loop: an original melody composed for this app,
synthesized here (plucked string, drone and hand drum), so it uses no third-party recording.
Needs ffmpeg."""
import array, math, pathlib, random, subprocess

RATE = 32000
BEAT = 60 / 96
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "theme.mp3"
random.seed(7)

def freq(semitones_from_d4):
    return 293.66 * 2 ** (semitones_from_d4 / 12)

# D Dorian. (semitones above D4 or None for a rest, length in beats); each line is two 4/4 bars.
MELODY = [
    (0, 1), (7, .5), (5, .5), (3, 1), (5, 1),    (7, 1.5), (9, .5), (7, 2),
    (10, 1), (9, .5), (7, .5), (5, 1), (3, 1),   (5, 1.5), (3, .5), (2, 2),
    (7, 1), (12, 1), (10, .5), (9, .5), (7, 1),  (9, 1.5), (5, .5), (7, 2),
    (3, .5), (5, .5), (7, 1), (5, .5), (3, .5), (2, 1),   (0, 3), (None, 1),
]
BASS = [-24, -24, -17, -19, -24, -17, -19, -24]  # one low note per bar pair

total = int(sum(b for _, b in MELODY) * BEAT * RATE)
mix = [0.0] * total

def add(at, samples):
    for i, s in enumerate(samples):
        mix[(at + i) % total] += s  # tails wrap round, so the loop has no seam

def pluck(f, seconds, gain):  # Karplus-Strong string
    n = max(2, round(RATE / f))
    line = [random.uniform(-1, 1) for _ in range(n)]
    for i in range(1, n):
        line[i] = (line[i] + line[i - 1]) / 2
    out, length = [], int(seconds * RATE)
    for i in range(length):
        s = line[i % n]
        line[i % n] = 0.996 * (s + line[(i + 1) % n]) / 2
        out.append(s * gain * min(1, (length - i) / 800))
    return out

def drone(f, seconds, gain):
    length = int(seconds * RATE)
    return [gain * min(1, i / 4000, (length - i) / 4000) *
            (math.sin(2 * math.pi * f * i / RATE) + 0.3 * math.sin(4 * math.pi * f * i / RATE))
            for i in range(length)]

def drum(f, gain):
    return [gain * math.exp(-i / (RATE * 0.07)) * math.sin(2 * math.pi * f * i / RATE)
            for i in range(int(RATE * 0.3))]

t = 0.0
for note, beats in MELODY:
    if note is not None:
        add(int(t * RATE), pluck(freq(note), beats * BEAT + 0.6, 0.55))
    t += beats * BEAT
for i, note in enumerate(BASS):
    add(int(i * 8 * BEAT * RATE), drone(freq(note), 8 * BEAT, 0.11))
for bar in range(16):
    for beat, f, gain in ((0, 90, 0.30), (1.5, 180, 0.10), (2, 90, 0.18), (3, 180, 0.12)):
        add(int((bar * 4 + beat) * BEAT * RATE), drum(f, gain))

peak = max(map(abs, mix))
pcm = array.array("h", (int(s / peak * 26000) for s in mix))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
                "-i", "-", "-b:a", "96k", str(OUT)], input=pcm.tobytes(), check=True)
print(f"{OUT} {total / RATE:.1f}s")
