"""Renders every spoken line of the demo to its own wav, and writes build/tts/durations.json for record.mjs.

    uvx --python 3.12 --with mlx-audio --with soundfile python submission/video/tts.py [ID ...]

Lines live in lines.json: {"N1": {"who": "narrator", "text": "..."}, ...}. Each "who" maps to one voice in VOICES:
a macOS system voice (`say`) or a Qwen3-TTS VoiceDesign description (mlx-audio). Nobody's real voice is cloned.
"app" lines are the app's own spoken Hindi (browser speechSynthesis in real use, which a headless capture cannot
record), so they get a system voice, as a browser would use.
Output: build/tts/<id>.wav (48 kHz mono, edges trimmed, peaks under -3 dBFS) and durations.json ({id: s, id_lead: s}).
Takes are cached by (voice, text): editing one line only re-renders that line.
"""
import json, hashlib, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "build" / "tts"; (OUT / "cache").mkdir(parents=True, exist_ok=True)
LINES = json.loads((HERE / "lines.json").read_text())
ONLY = [a for a in sys.argv[1:] if not a.startswith("--")]

NARRATOR = ("A calm Indian man in his thirties, speaking clear Indian English with a light, natural Indian accent. "
            "Warm, unhurried and friendly, like explaining something to a neighbour. Not dramatic, not salesy.")
VOICES = {
    "narrator": ("qwen", NARRATOR, "english", 1234),
    "narrator_hi": ("qwen", "An Indian man in his thirties speaking natural everyday Hindi, clear and relaxed, normal speed.", "auto", 1234),
    "kamla": ("qwen", "A 62-year-old Indian woman from a village in Uttar Pradesh, speaking simple everyday Hindi to a doctor. "
                      "Soft, slightly tired voice, slow and natural.", "auto", 77),
    "app": ("say", "Lekha", 165),
}


def ff(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *map(str, args)], check=True)


def measure(wav):
    """(leading silence, duration) in seconds."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(wav), "-af", "silencedetect=n=-40dB:d=0.05", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)],
                               capture_output=True, text=True).stdout)
    lead = 0.0
    lines = [l for l in r.splitlines() if "silence_" in l]
    if lines and "silence_start: 0" in lines[0].replace("silence_start: -0", "silence_start: 0"):
        for l in lines:
            if "silence_end" in l:
                lead = float(l.split("silence_end:")[1].split("|")[0]); break
    return lead, dur


def finish(raw, dst):
    ff("-i", raw, "-af",
       "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.10,areverse,"
       "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15,areverse,"
       "aresample=48000,alimiter=limit=0.7:level=false", "-ac", "1", dst)


model = None
dur_path = OUT / "durations.json"
durations = json.loads(dur_path.read_text()) if dur_path.exists() else {}
for lid, spec in LINES.items():
    if ONLY and lid not in ONLY: continue
    v = VOICES[spec["who"]]
    text = spec["text"]
    seed = spec.get("seed", 0)
    cache = OUT / "cache" / f"{hashlib.sha1(json.dumps([v, text] + ([seed] if seed else [])).encode()).hexdigest()[:12]}.wav"
    if not cache.exists():
        raw = cache.with_suffix(".raw.wav")
        if v[0] == "qwen":
            import numpy as np, soundfile as sf, mlx.core as mx
            if model is None:
                from mlx_audio.tts.utils import load_model
                model = load_model("mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit")
            for attempt in range(4):
                mx.random.seed(v[3] + seed + attempt)
                au = np.concatenate([np.array(r.audio, dtype=np.float32) for r in model.generate(text=text, instruct=v[1], lang_code=v[2])])
                secs = len(au) / model.sample_rate
                if secs < 2.0 + len(text) * 0.11: break  # runaway takes babble far past the text length
                print(f"  {lid}: take {attempt} ran long ({secs:.1f}s), retrying", flush=True)
            sf.write(raw, au, model.sample_rate)
        else:
            aiff = cache.with_suffix(".aiff")
            subprocess.run(["say", "-v", v[1], "-r", str(v[2]), "-o", str(aiff), text], check=True)
            ff("-i", aiff, raw); aiff.unlink()
        finish(raw, cache); raw.unlink()
    dst = OUT / f"{lid}.wav"
    dst.write_bytes(cache.read_bytes())
    lead, dur = measure(dst)
    durations[lid] = round(dur, 3); durations[f"{lid}_lead"] = round(lead, 3)
    print(f"{lid:4} {dur:5.2f}s  {spec['who']:11} {text}", flush=True)

durations = {k: v for k, v in durations.items() if k.split("_lead")[0] in LINES}
dur_path.write_text(json.dumps(durations, indent=1))
print(f"total speech {sum(v for k, v in durations.items() if not k.endswith('_lead')):.1f}s")
