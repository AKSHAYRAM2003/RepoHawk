"""Original music for the agents film: 48 s at 120 beats a minute. Needs numpy.
    python3 agents-music.py film/agents-music.wav
"""
import sys
import wave

import numpy as np

SR, LENGTH = 48000, 48.0
out = np.zeros((int(SR * LENGTH) + SR * 4, 2))
rng = np.random.default_rng(7)


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def put(sound, start, gain=1.0, pan=0.0):
    i = int(start * SR)
    n = min(len(sound), len(out) - i)
    out[i : i + n, 0] += sound[:n] * gain * np.sqrt((1 - pan) / 2)
    out[i : i + n, 1] += sound[:n] * gain * np.sqrt((1 + pan) / 2)


def pluck(midi, length=0.7):
    t = np.arange(int(SR * length)) / SR
    tone = sum(np.sin(2 * np.pi * hz(midi) * k * t) * np.exp(-t * (5 + 5 * k)) / k**1.3 for k in range(1, 6))
    return tone * np.minimum(1, t * 400) * np.minimum(1, (length - t) * 40)


def pad(midi, length):
    t = np.arange(int(SR * length)) / SR
    tone = sum(np.sin(2 * np.pi * hz(midi) * d * t + p) + 0.25 * np.sin(4 * np.pi * hz(midi) * d * t) for d, p in ((0.997, 0), (1, 1), (1.003, 2)))
    return tone * np.minimum(1, t / 0.35) * np.minimum(1, (length - t) / 0.5)


def bass(midi, length):
    t = np.arange(int(SR * length)) / SR
    return (np.sin(2 * np.pi * hz(midi) * t) + 0.3 * np.sin(4 * np.pi * hz(midi) * t)) * np.minimum(1, t * 200) * np.minimum(1, (length - t) * 30) * np.exp(-t * 1.6)


t = np.arange(int(SR * 0.3)) / SR
kick = np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 30)))) * np.exp(-t * 13)
t = np.arange(int(SR * 0.07)) / SR
hat = np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t * 90)
t = np.arange(int(SR * 0.2)) / SR
clap = np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t * 26) * (1 + (t < 0.02) * np.sin(t * 900))

# F, G, E minor, A minor: hopeful, and never quite home until the logo.
chords = [(53, [65, 69, 72, 76]), (55, [67, 71, 74, 76]), (52, [64, 67, 71, 74]), (57, [64, 69, 72, 76])]
for bar in range(23):
    start = bar * 2.0
    root, notes = chords[bar % 4]
    if bar == 22:
        root, notes = 48, [64, 67, 72, 76]
    full = 3 <= bar < 20
    for n in notes:
        put(pad(n - 12, 2.5 if bar < 22 else 4), start, 0.035 + 0.01 * (bar == 22))
    # The tune thins out under each title card, so a new agent gets a clean entrance.
    title = start in (6, 18, 30)
    for step in range(8 if 1 <= bar < 22 else 1):
        if title and step % 2:
            continue
        note = notes[[0, 2, 1, 3, 2, 0, 3, 1][step]] + (12 if step in (3, 6) else 0)
        put(pluck(note), start + step * 0.25, 0.10, 0.45 * (-1) ** step)
        put(pluck(note), start + step * 0.25 + 0.375, 0.03, -0.6 * (-1) ** step)
    if full:
        for beat in range(4):
            put(kick, start + beat * 0.5, 0.42)
            put(hat, start + beat * 0.5 + 0.25, 0.05, 0.25)
            if beat % 2 and not title:
                put(clap, start + beat * 0.5, 0.055, -0.1)
        for step, length in ((0, 0.45), (1.5, 0.24), (2, 0.45), (3.5, 0.24)):
            put(bass(root - 12, length), start + step * 0.5, 0.26)
    elif bar == 22:
        put(bass(root - 12, 2.5), start, 0.3)
        put(kick, start, 0.4)

out = out[: int(SR * LENGTH)]
end = np.arange(len(out)) / SR
out *= np.clip((LENGTH - end) / 1.6, 0, 1)[:, None] * np.clip(end / 0.05, 0, 1)[:, None]
out = np.tanh(out * 1.3)
out *= 0.7 / np.abs(out).max()
with wave.open(sys.argv[1], "wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((out * 32767).astype("<i2").tobytes())
