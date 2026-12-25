"""Gun sounds, synthesised: a crack, a body that drops in pitch, a filtered tail and loose metal."""
import math
import random
import struct
import subprocess
import wave
from pathlib import Path

RATE = 44100
SHOTS = {  # length, crack, body (from Hz, to Hz, level), tail (cutoff, decay, level), metal
    "pistol": (.45, .9, (320, 90, .7), (2600, .07, .8), .25),
    "sweeper": (.95, 1.0, (190, 42, 1.2), (1300, .17, 1.2), .12),
    "winch": (.34, .7, (260, 100, .6), (3200, .045, .7), .5),
    "rifle": (1.3, 1.2, (240, 48, 1.0), (1900, .24, 1.0), .15),
    "blast_small": (2.0, 1.3, (120, 34, 1.3), (900, .38, 1.5), .1),
    "blast_big": (3.0, 1.4, (90, 26, 1.6), (600, .7, 1.8), .05),
    "carbine": (.55, 1.0, (230, 65, .9), (2300, .09, .9), .3),
}


def clicks(length, hits, seed):
    """Small struck-metal sounds: (time, pitch, level)."""
    r, out = random.Random(seed), [0.0] * int(length * RATE)
    for at, hz, lvl in hits:
        modes = [(hz * k * r.uniform(.98, 1.02), lvl / (i + 1)) for i, k in enumerate((1, 2.32, 4.25, 6.63))]
        for n in range(int(at * RATE), len(out)):
            t = n / RATE - at
            if t > .12:
                break
            out[n] += sum(a * math.sin(2 * math.pi * f * t) for f, a in modes) * math.exp(-t * 55) + r.uniform(-1, 1) * lvl * math.exp(-t * 420)
    return out


def shot(name):
    length, crack, (f0, f1, body), (cut, decay, tail), metal = SHOTS[name]
    r, n = random.Random(name), int(length * RATE)
    ring = clicks(length, [(.045, 1900, metal * .25), (.085, 1300, metal * .2)], name)
    out, lp, lp2, ph = [], 0.0, 0.0, 0.0
    for i in range(n):
        t = i / RATE
        w = r.uniform(-1, 1)
        k = 1 - math.exp(-2 * math.pi * (cut * math.exp(-t * 5) + 220) / RATE)
        lp += k * (w - lp)
        lp2 += k * (lp - lp2)
        ph += 2 * math.pi * (f1 + (f0 - f1) * math.exp(-t * 38)) / RATE
        v = w * crack * math.exp(-t * 330) + math.sin(ph) * body * math.exp(-t / (decay * .75)) + lp2 * 3 * tail * math.exp(-t / decay)
        out.append(math.tanh(1.7 * v) + ring[i])
    return out


def write(samples, path):
    peak = max(abs(s) for s in samples)
    fade = min(900, len(samples) // 4)
    data = [s / peak * .92 * min(1, (len(samples) - i) / fade) for i, s in enumerate(samples)]
    wav = Path(str(path) + ".wav")
    wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav), "wb") as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", int(d * 32767)) for d in data))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-c:a", "libvorbis", "-q:a", "4", "-map_metadata", "-1",
                    "-fflags", "+bitexact", "-flags:a", "+bitexact", str(path) + ".ogg"], check=True)
    wav.unlink()


FOLEY = {
    "beep": (.12, [(0, 1250, .5)]),
    "dry": (.12, [(0, 2300, .6)]), "open": (.4, [(0, 1500, .6), (.13, 900, .8), (.2, 1900, .3)]),
    "close": (.35, [(0, 1100, .7), (.09, 1700, .9)]), "hit": (.1, [(0, 2900, .5)]), "chip": (.16, [(0, 3400, .5), (.03, 2500, .3)]),
}

if __name__ == "__main__":  # results are kept in assets/sounds; run again only to change them
    dest = Path(__file__).resolve().parent.parent / "assets/sounds"
    for n in SHOTS:
        write(shot(n), dest / n)
    for n, (length, hits) in FOLEY.items():
        write(clicks(length, hits, n), dest / n)
