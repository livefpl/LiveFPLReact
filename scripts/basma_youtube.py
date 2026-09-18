#!/usr/bin/env python3
"""
Basma song pipeline for a server:

  YouTube URL → MP3 → isolate vocals → average H1–H8 histogram

Same fingerprint as basma.html (YIN + 8 harmonics, median across sung frames).

Install (once):
  sudo apt install -y ffmpeg
  pip install yt-dlp numpy scipy librosa soundfile
  pip install demucs          # optional, much better vocal isolation

Run:
  python3 basma_youtube.py "https://www.youtube.com/watch?v=XXXX"
  python3 basma_youtube.py URL --out ./basma-out --seconds 60
  python3 basma_youtube.py URL --no-demucs          # HPSS only (faster, weaker)
  python3 basma_youtube.py URL --cookies cookies.txt
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

A4 = 440.0
NOTE_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"]
HARM_COUNT = 8
TARGET_SR = 22050
HP_HZ = 90.0
PITCH_MIN = 70.0
PITCH_MAX = 900.0
YIN_FRAME = 2048
YIN_HOP = 2048
FFT_N = 4096
HARM_WIN_HZ = 8.0
HARM_WIN_PCT = 0.018
MIN_VOICED = 10
SILENCE_RMS = 0.003


def hz_to_note(hz: float) -> str:
    midi = 69 + 12 * math.log2(max(hz, 1e-6) / A4)
    nearest = int(round(midi))
    pc = ((nearest % 12) + 12) % 12
    octave = nearest // 12 - 1
    return f"{NOTE_NAMES[pc]}{octave}"


def percent_share(harms: np.ndarray) -> list[float]:
    raw = np.maximum(harms, 0.0)
    s = float(raw.sum()) or 1.0
    pct = raw / s * 100.0
    pct[0] += 100.0 - pct.sum()
    return pct.tolist()


def print_hist(pcts: list[float]) -> None:
    mx = max(pcts) or 1.0
    print("\n  H   share   bar")
    print("  --  -----   ---")
    for i, p in enumerate(pcts, 1):
        bar = "█" * int(round(p / mx * 24))
        print(f"  H{i}  {p:5.1f}%  {bar}")
    print()


def loudest_window(y: np.ndarray, sr: int, max_sec: float) -> np.ndarray:
    max_n = int(max_sec * sr)
    if y.shape[-1] <= max_n:
        return y
    hop = max(1, int(sr * 0.5))
    best_i, best_e = 0, -1.0
    mono = y if y.ndim == 1 else y.mean(axis=0)
    for i in range(0, mono.size - max_n + 1, hop):
        sl = mono[i : i + max_n : 16]
        e = float(np.dot(sl, sl))
        if e > best_e:
            best_e, best_i = e, i
    if y.ndim == 1:
        return y[best_i : best_i + max_n]
    return y[:, best_i : best_i + max_n]


def highpass(y: np.ndarray, sr: int, hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * hz)
    a = rc / (rc + 1.0 / sr)
    out = np.empty_like(y)
    prev_x = float(y[0]) if y.size else 0.0
    prev_y = 0.0
    for i, xi in enumerate(y):
        yi = a * (prev_y + float(xi) - prev_x)
        out[i] = yi
        prev_x, prev_y = float(xi), yi
    return out


def isolate_hpss(y: np.ndarray, sr: int) -> np.ndarray:
    """Center + high-pass + harmonic/percussive split (browser-style fallback)."""
    import librosa

    if y.ndim == 2:
        y = 0.5 * (y[0] + y[1])
    y = librosa.resample(y, orig_sr=sr, target_sr=TARGET_SR)
    y = highpass(y.astype(np.float64), TARGET_SR, HP_HZ).astype(np.float32)
    harm, _perc = librosa.effects.hpss(y)
    harm = highpass(harm.astype(np.float64), TARGET_SR, HP_HZ).astype(np.float32)
    peak = float(np.max(np.abs(harm))) or 1.0
    return (0.9 * harm / peak).astype(np.float32), TARGET_SR


def isolate_demucs(wav_path: Path, out_dir: Path) -> Path:
    cmd = [
        sys.executable, "-m", "demucs",
        "--two-stems", "vocals",
        "-n", "htdemucs",
        "-o", str(out_dir),
        str(wav_path),
    ]
    print("isolating vocals with demucs (htdemucs)…")
    subprocess.check_call(cmd)
    found = list(out_dir.glob("**/vocals.wav"))
    if not found:
        raise FileNotFoundError("demucs ran but vocals.wav was not found")
    return found[0]


def parabolic_peak(mag: np.ndarray, bin_i: int) -> float:
    y0 = mag[bin_i - 1] if bin_i > 0 else 0.0
    y1 = mag[bin_i]
    y2 = mag[bin_i + 1] if bin_i + 1 < mag.size else 0.0
    denom = y0 - 2 * y1 + y2
    delta = 0.0 if denom == 0 else (0.5 * (y0 - y2) / denom)
    return float(y1 - 0.25 * (y0 - y2) * delta)


def extract_frame_harmonics(frame: np.ndarray, f0: float, sr: int, window: np.ndarray) -> np.ndarray:
    n = window.size
    x = np.zeros(n, dtype=np.float64)
    copy = min(frame.size, n)
    x[:copy] = frame[:copy] * window[:copy]
    mag = np.abs(np.fft.rfft(x))
    bin_hz = sr / n
    harms = np.zeros(HARM_COUNT, dtype=np.float64)
    for h in range(1, HARM_COUNT + 1):
        target = f0 * h
        if target >= sr / 2 - bin_hz:
            continue
        half = max(HARM_WIN_HZ, target * HARM_WIN_PCT)
        lo = max(1, int(math.floor((target - half) / bin_hz)))
        hi = min(mag.size - 2, int(math.ceil((target + half) / bin_hz)))
        best = lo + int(np.argmax(mag[lo : hi + 1]))
        harms[h - 1] = max(0.0, parabolic_peak(mag, best))
    mx = float(np.max(harms)) or 1e-12
    return (harms / mx).astype(np.float64)


def analyze_harmonics(y: np.ndarray, sr: int) -> dict:
    import librosa

    f0s, voiced, _probs = librosa.pyin(
        y,
        fmin=PITCH_MIN,
        fmax=PITCH_MAX,
        sr=sr,
        frame_length=YIN_FRAME,
        hop_length=YIN_HOP,
    )
    rms = librosa.feature.rms(y=y, frame_length=YIN_FRAME, hop_length=YIN_HOP)[0]
    n_frames = min(len(f0s), len(rms))
    win = np.hanning(FFT_N)
    frame_harms = []
    kept_f0 = []
    for i in range(n_frames):
        if not voiced[i] or not np.isfinite(f0s[i]) or rms[i] < SILENCE_RMS:
            continue
        # pyin voiced flag is the analogue of YIN confidence >= 0.5
        start = i * YIN_HOP + (YIN_FRAME - FFT_N) // 2
        if start < 0:
            start = 0
        if start + FFT_N > y.size:
            start = max(0, y.size - FFT_N)
        sl = y[start : start + FFT_N]
        if sl.size < FFT_N:
            continue
        frame_harms.append(extract_frame_harmonics(sl, float(f0s[i]), sr, win))
        kept_f0.append(float(f0s[i]))

    if len(frame_harms) < MIN_VOICED:
        raise RuntimeError(
            f"not enough sung frames ({len(frame_harms)}). try a clearer vocal section."
        )

    stacked = np.stack(frame_harms, axis=0)
    agg = np.median(stacked, axis=0)
    agg = agg / (float(np.max(agg)) or 1e-12)
    pcts = percent_share(agg)
    f0_med = float(np.median(kept_f0))
    f0_min, f0_max = float(np.min(kept_f0)), float(np.max(kept_f0))
    return {
        "ok": True,
        "voiced_frames": len(frame_harms),
        "duration_sec": y.size / sr,
        "f0_median_hz": round(f0_med, 2),
        "f0_min_hz": round(f0_min, 2),
        "f0_max_hz": round(f0_max, 2),
        "note_median": hz_to_note(f0_med),
        "note_span": f"{hz_to_note(f0_min)} → {hz_to_note(f0_max)}",
        "harmonics": [round(float(v), 4) for v in agg],
        "histogram_pct": [round(p, 1) for p in pcts],
    }


def download_mp3(url: str, out_dir: Path, cookies: str | None) -> Path:
    try:
        from yt_dlp import YoutubeDL
    except ImportError as e:
        raise SystemExit("pip install yt-dlp") from e

    out_dir.mkdir(parents=True, exist_ok=True)
    tmpl = str(out_dir / "source.%(ext)s")
    opts = {
        "format": "bestaudio/best",
        "outtmpl": tmpl,
        "noplaylist": True,
        "postprocessors": [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": "mp3",
            "preferredquality": "192",
        }],
        "noprogress": False,
    }
    if cookies:
        opts["cookiefile"] = cookies
    print(f"downloading audio → mp3\n  {url}")
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
        title = (info or {}).get("title") or "source"
    mp3 = out_dir / "source.mp3"
    if not mp3.exists():
        hits = list(out_dir.glob("source.*"))
        if not hits:
            raise FileNotFoundError("yt-dlp finished but source.mp3 was not created (is ffmpeg installed?)")
        mp3 = hits[0]
    print(f"saved {mp3.name}  ({title})")
    return mp3


def to_wav_for_demucs(src: Path, wav: Path, seconds: float) -> None:
    """Decode with librosa, keep loudest window, write wav for demucs."""
    import librosa

    y, sr = librosa.load(str(src), sr=None, mono=False)
    if y.ndim == 1:
        y = y[np.newaxis, :]
    y = loudest_window(y, sr, seconds)
    # demucs wants (samples, channels)
    sf.write(str(wav), y.T, sr)


def ffmpeg_mp3(wav: Path, mp3: Path) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return
    subprocess.check_call(
        [ffmpeg, "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "4", str(mp3)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> int:
    p = argparse.ArgumentParser(description="YouTube → vocals → Basma H1–H8 histogram")
    p.add_argument("url", help="YouTube URL or 11-char video id")
    p.add_argument("--out", default="./basma-out", help="output folder")
    p.add_argument("--seconds", type=float, default=60.0, help="analyze loudest N seconds (default 60)")
    p.add_argument("--no-demucs", action="store_true", help="skip demucs, use HPSS only")
    p.add_argument("--cookies", default=None, help="cookies.txt if YouTube asks to log in")
    p.add_argument("--json", action="store_true", help="print JSON only")
    args = p.parse_args()

    url = args.url.strip()
    if len(url) == 11 and "/" not in url:
        url = f"https://www.youtube.com/watch?v={url}"

    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)

    mp3 = download_mp3(url, out, args.cookies)

    import librosa

    mix, mix_sr = librosa.load(str(mp3), sr=None, mono=False)
    if mix.ndim == 1:
        mix = mix[np.newaxis, :]
    mix_win = loudest_window(mix, mix_sr, args.seconds)
    clip = out / "clip.wav"
    sf.write(str(clip), mix_win.T, mix_sr)

    vocals_wav = out / "vocals.wav"
    method = "hpss"
    if not args.no_demucs:
        try:
            import demucs  # noqa: F401
            vocals_wav = isolate_demucs(clip, out / "demucs")
            method = "demucs-htdemucs"
        except Exception as e:
            print(f"demucs unavailable ({e}); falling back to HPSS")
            args.no_demucs = True

    if args.no_demucs or method == "hpss":
        y_v, sr_v = isolate_hpss(mix_win, mix_sr)
        sf.write(str(vocals_wav), y_v, sr_v)
        method = "hpss"
    else:
        y_v, sr_v = librosa.load(str(vocals_wav), sr=TARGET_SR, mono=True)
        peak = float(np.max(np.abs(y_v))) or 1.0
        y_v = (0.9 * y_v / peak).astype(np.float32)

    vocals_mp3 = out / "vocals.mp3"
    ffmpeg_mp3(vocals_wav, vocals_mp3)

    print("analyzing harmonics…")
    result = analyze_harmonics(y_v, sr_v)
    result["source_mp3"] = str(mp3)
    result["vocals_wav"] = str(vocals_wav)
    result["vocals_mp3"] = str(vocals_mp3) if vocals_mp3.exists() else None
    result["isolation"] = method
    result["window_sec"] = args.seconds

    report = out / "histogram.json"
    report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0

    print(f"\nisolation: {method}")
    print(f"sung frames: {result['voiced_frames']}")
    print(f"pitch: {result['note_span']}  (median {result['note_median']} / {result['f0_median_hz']} Hz)")
    print_hist(result["histogram_pct"])
    print(f"wrote {report}")
    print(f"vocals: {vocals_wav}")
    if vocals_mp3.exists():
        print(f"vocals mp3: {vocals_mp3}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        raise SystemExit(130)
