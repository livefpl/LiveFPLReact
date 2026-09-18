#!/usr/bin/env python3
"""
Build instrument-harmonics.json from:
  1) SHARC (Sandell Harmonic Archive) — measured orchestral spectra
  2) Local analysis of Creative Commons Arabic instrument recordings

SHARC amps are linear; we take H1–H8 and normalize so max = 1.
SHARC: https://github.com/gregsandell/sharc
Arabic: Freesound CC recordings analyzed with YIN + FFT (same method as basma.html)
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARC_JSON = ROOT / "tmp-sharc" / "json"
ARABIC_DIR = ROOT / "tmp-arabic-wavs"
OUT = ROOT / "instrument-harmonics.json"
A4 = 440.0

INSTRUMENT_MAP = {
    "violin": {"id": "violin", "nameEn": "Violin", "nameAr": "كمان", "emoji": "🎻", "sharc": "violin_vibrato", "dynamic": "mf", "technique": "sustain-vibrato"},
    "viola": {"id": "viola", "nameEn": "Viola", "nameAr": "فيولا", "emoji": "🎻", "sharc": "viola_vibrato", "dynamic": "mf", "technique": "sustain-vibrato"},
    "cello": {"id": "cello", "nameEn": "Cello", "nameAr": "تشيللو", "emoji": "🎻", "sharc": "cello_vibrato", "dynamic": "mf", "technique": "sustain-vibrato"},
    "doubleBass": {"id": "doubleBass", "nameEn": "Double Bass", "nameAr": "كونترباص", "emoji": "🎻", "sharc": "CB", "dynamic": "mf", "technique": "sustain"},
    "flute": {"id": "flute", "nameEn": "Flute", "nameAr": "فلوت", "emoji": "🪈", "sharc": "flute_vibrato", "dynamic": "mf", "technique": "sustain-vibrato"},
    "clarinet": {"id": "clarinet", "nameEn": "Clarinet", "nameAr": "كلارينيت", "emoji": "🎷", "sharc": "Bb_clarinet", "dynamic": "mf", "technique": "sustain"},
    "oboe": {"id": "oboe", "nameEn": "Oboe", "nameAr": "أوبوا", "emoji": "🎷", "sharc": "oboe", "dynamic": "mf", "technique": "sustain"},
    "bassoon": {"id": "bassoon", "nameEn": "Bassoon", "nameAr": "باصون", "emoji": "🎷", "sharc": "bassoon", "dynamic": "mf", "technique": "sustain"},
    "trumpet": {"id": "trumpet", "nameEn": "Trumpet", "nameAr": "ترومبيت", "emoji": "🎺", "sharc": "C_trumpet", "dynamic": "mf", "technique": "sustain"},
    "trombone": {"id": "trombone", "nameEn": "Trombone", "nameAr": "ترومبون", "emoji": "🎺", "sharc": "trombone", "dynamic": "mf", "technique": "sustain"},
    "horn": {"id": "horn", "nameEn": "French Horn", "nameAr": "هورن", "emoji": "🎺", "sharc": "French_horn", "dynamic": "mf", "technique": "sustain"},
    "tuba": {"id": "tuba", "nameEn": "Tuba", "nameAr": "توبا", "emoji": "🎺", "sharc": "tuba", "dynamic": "mf", "technique": "sustain"},
    "englishHorn": {"id": "englishHorn", "nameEn": "English Horn", "nameAr": "كور أنجليه", "emoji": "🎷", "sharc": "English_horn", "dynamic": "mf", "technique": "sustain"},
}

NOTE_RE = re.compile(r"^([a-g])(s)?(\d+)$", re.I)
FLAT_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

ARABIC_META = {
    "oud": ("Oud", "عود", "🎸"),
    "qanun": ("Qanun", "قانون", "🎹"),
    "nay": ("Nay", "ناي", "🪈"),
    "ney": ("Nay", "ناي", "플루트"),
}


def note_to_display(note_key: str) -> tuple[str, float]:
    m = NOTE_RE.match(note_key)
    if not m:
        return note_key.upper(), 0.0
    letter, sharp, oct_s = m.group(1).upper(), m.group(2), int(m.group(3))
    pc_map = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    pc = pc_map[letter] + (1 if sharp else 0)
    name = f"{FLAT_NAMES[pc]}{oct_s}"
    midi = (oct_s + 1) * 12 + pc
    hz = A4 * (2 ** ((midi - 69) / 12))
    return name, hz


def normalize_h8(amps: list[float]) -> list[float]:
    vals = [max(0.0, float(a)) for a in amps[:8]]
    while len(vals) < 8:
        vals.append(0.0)
    mx = max(vals) if vals else 0.0
    if mx <= 0:
        return [0.0] * 8
    return [round(v / mx, 4) for v in vals]


def load_sharc_note(path: Path) -> dict | None:
    data = json.loads(path.read_text(encoding="utf-8"))
    harms = data.get("harmonics") or []
    if not harms:
        return None
    by_num = {int(h["num"]): float(h["amp"]) for h in harms if "num" in h and "amp" in h}
    amps = [by_num.get(i, 0.0) for i in range(1, 9)]
    if max(amps) <= 0:
        return None
    note_key = data.get("note") or path.stem
    note_name, hz_calc = note_to_display(note_key)
    fund = float(data.get("fundfreq") or hz_calc)
    return {
        "note": note_name,
        "frequency": round(fund, 3),
        "dynamic": "mf",
        "technique": "sustain",
        "harmonics": normalize_h8(amps),
        "source": "SHARC",
    }


def subsample_notes(samples: list[dict], max_n: int = 16) -> list[dict]:
    if len(samples) <= max_n:
        return samples
    samples = sorted(samples, key=lambda s: s["frequency"])
    idxs = [round(i * (len(samples) - 1) / (max_n - 1)) for i in range(max_n)]
    seen, out = set(), []
    for i in idxs:
        if i in seen:
            continue
        seen.add(i)
        out.append(samples[i])
    return out


def build_from_sharc() -> list[dict]:
    instruments = []
    for meta in INSTRUMENT_MAP.values():
        folder = SHARC_JSON / meta["sharc"]
        if not folder.is_dir():
            print(f"SKIP missing SHARC folder: {meta['sharc']}")
            continue
        samples = []
        for fp in sorted(folder.glob("*.json")):
            sample = load_sharc_note(fp)
            if not sample:
                continue
            sample["dynamic"] = meta["dynamic"]
            sample["technique"] = meta["technique"]
            samples.append(sample)
        samples = subsample_notes(samples, 16)
        if not samples:
            continue
        instruments.append({
            "id": meta["id"],
            "nameEn": meta["nameEn"],
            "nameAr": meta["nameAr"],
            "emoji": meta["emoji"],
            "family": "western-orchestral",
            "source": "SHARC (Sandell Harmonic Archive)",
            "sourceUrl": "https://github.com/gregsandell/sharc",
            "samples": samples,
        })
        print(f"SHARC {meta['id']}: {len(samples)} notes")
    return instruments


def try_analyze_arabic(arabic_dir: Path) -> list[dict]:
    if not arabic_dir.is_dir():
        return []
    import numpy as np

    def load_audio(path: Path):
        import librosa
        audio, sr = librosa.load(str(path), sr=44100, mono=True)
        return audio.astype(np.float64), int(sr)

    def yin_f0(frame, sr, fmin=50, fmax=1200, thresh=0.12):
        n = len(frame)
        tau_max = min(int(sr / fmin), n - 2)
        tau_min = max(2, int(sr / fmax))
        if tau_max <= tau_min:
            return 0.0, 0.0
        diff = np.zeros(tau_max + 1)
        for tau in range(1, tau_max + 1):
            d = frame[: n - tau] - frame[tau:n]
            diff[tau] = np.sum(d * d)
        cmnd = np.ones(tau_max + 1)
        running = 0.0
        for tau in range(1, tau_max + 1):
            running += diff[tau]
            cmnd[tau] = 1.0 if running == 0 else diff[tau] * tau / running
        tau_est = -1
        for tau in range(tau_min, tau_max):
            if cmnd[tau] < thresh:
                while tau + 1 < tau_max and cmnd[tau + 1] < cmnd[tau]:
                    tau += 1
                tau_est = tau
                break
        if tau_est < 0:
            tau_est = int(np.argmin(cmnd[tau_min:tau_max + 1]) + tau_min)
            if cmnd[tau_est] > 0.35:
                return 0.0, 0.0
        return sr / tau_est, 1.0 - float(cmnd[tau_est])

    def extract_harms(x, f0, sr, n_fft=8192):
        if len(x) < n_fft:
            pad = np.zeros(n_fft)
            pad[: len(x)] = x
            x = pad
        else:
            start = (len(x) - n_fft) // 2
            x = x[start:start + n_fft]
        win = np.hanning(n_fft)
        mag = np.abs(np.fft.rfft(x * win))
        bin_hz = sr / n_fft
        harms = []
        for h in range(1, 9):
            target = f0 * h
            if target >= sr / 2:
                harms.append(0.0)
                continue
            half = max(8.0, target * 0.018)
            lo = max(1, int((target - half) / bin_hz))
            hi = min(len(mag) - 2, int((target + half) / bin_hz))
            if hi <= lo:
                harms.append(0.0)
                continue
            best = lo + int(np.argmax(mag[lo:hi + 1]))
            y0 = mag[best - 1] if best > 0 else mag[best]
            y1 = mag[best]
            y2 = mag[best + 1] if best + 1 < len(mag) else mag[best]
            denom = (y0 - 2 * y1 + y2)
            delta = 0.0 if denom == 0 else 0.5 * (y0 - y2) / denom
            amp = float(y1 - 0.25 * (y0 - y2) * delta)
            harms.append(max(0.0, amp))
        return normalize_h8(harms)

    def find_stable_runs(audio, sr):
        frame, hop = 2048, 512
        pitches = []
        for i in range(0, len(audio) - frame, hop):
            fr = audio[i:i + frame]
            rms = float(np.sqrt(np.mean(fr ** 2)))
            if rms < 0.012:
                continue
            f0, conf = yin_f0(fr, sr)
            if conf >= 0.72 and f0 > 0:
                pitches.append((i, f0, conf, rms))
        runs, cur = [], []
        for p in pitches:
            if not cur:
                cur = [p]
                continue
            cents = abs(1200 * math.log2(p[1] / cur[0][1]))
            gap = p[0] - cur[-1][0]
            if cents <= 80 and gap < hop * 8:
                cur.append(p)
            else:
                if len(cur) >= 8:
                    runs.append(cur)
                cur = [p]
        if len(cur) >= 8:
            runs.append(cur)
        return runs

    source_note = (
        "Analyzed from Freesound Creative Commons recordings (HQ previews). "
        "Oud/qanun: studio recordings by Ruhi Ayangil / Istanbul (xserra). "
        "Nay: CC0 / CC samples. Harmonics via YIN + FFT peak interpolation."
    )

    instruments = []
    for folder in sorted(arabic_dir.iterdir()):
        if not folder.is_dir():
            continue
        key = folder.name.lower()
        if key not in ARABIC_META:
            continue
        name_en, name_ar, emoji = ARABIC_META[key]
        # fix emoji typo if any
        if key in ("nay", "ney"):
            emoji = "플루트" if False else "🪈"
        samples = []
        seen_midi: set[int] = set()
        files = []
        for pat in ("*.wav", "*.flac", "*.mp3", "*.ogg"):
            files.extend(folder.glob(pat))
        for audio_path in sorted(files):
            try:
                audio, sr = load_audio(audio_path)
            except Exception as e:
                print(f"  fail read {audio_path.name}: {e}")
                continue
            runs = find_stable_runs(audio, sr)
            for run in sorted(runs, key=len, reverse=True):
                f0 = float(np.median([p[1] for p in run]))
                midi = int(round(69 + 12 * math.log2(f0 / A4)))
                if any(abs(midi - m) <= 1 for m in seen_midi):
                    continue
                center = run[len(run) // 2][0]
                start = max(0, center - 4096)
                end = min(len(audio), start + 8192)
                harms = extract_harms(audio[start:end], f0, sr)
                if max(harms) <= 0:
                    continue
                pc = midi % 12
                octv = midi // 12 - 1
                note = f"{FLAT_NAMES[pc]}{octv}"
                samples.append({
                    "note": note,
                    "frequency": round(f0, 3),
                    "dynamic": "mf",
                    "technique": "sustain",
                    "harmonics": harms,
                    "source": f"freesound-preview:{audio_path.name}",
                })
                seen_midi.add(midi)
                print(f"  AUDIO {key}/{audio_path.name} -> {note} {f0:.1f}Hz {harms}")
                if len(samples) >= 12:
                    break
            if len(samples) >= 12:
                break
        if samples:
            samples = sorted(samples, key=lambda s: s["frequency"])
            instruments.append({
                "id": "nay" if key == "ney" else key,
                "nameEn": name_en,
                "nameAr": name_ar,
                "emoji": "🪈" if key in ("nay", "ney") else emoji,
                "family": "arabic-maqam",
                "source": source_note,
                "sourceUrl": "https://freesound.org/",
                "samples": samples,
            })
    return instruments


def main():
    instruments = build_from_sharc()
    arabic = try_analyze_arabic(ARABIC_DIR)
    by_id = {i["id"]: i for i in instruments}
    for a in arabic:
        by_id[a["id"]] = a
    instruments = list(by_id.values())

    payload = {
        "version": 2,
        "notes": (
            "Western orchestral spectra from SHARC (Sandell Harmonic Archive): "
            "steady-state measured amplitudes, H1–H8 normalized so strongest = 1. "
            "Arabic instruments analyzed from Creative Commons Freesound recordings "
            "with the same YIN + harmonic extraction pipeline as basma.html."
        ),
        "sources": [
            {
                "id": "SHARC",
                "name": "Sandell Harmonic Archive",
                "url": "https://github.com/gregsandell/sharc",
                "license": "Public research dataset by Gregory Sandell",
            },
            {
                "id": "freesound-arabic",
                "name": "Freesound CC Arabic instrument recordings",
                "url": "https://freesound.org/",
                "license": "Creative Commons (see individual uploads: xserra, _bliind, DYEKHO)",
            },
        ],
        "instruments": instruments,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT} with {len(instruments)} instruments")


if __name__ == "__main__":
    main()
