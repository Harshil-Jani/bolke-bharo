"""Builds the final MP4 from the headless capture, the voice wavs and the cards.

    python3 submission/video/assemble.py

Inputs (all under build/): capture/*.jpg + timeline.json (record.mjs), tts/*.wav (tts.py), cards/*.png (cards.mjs).
Output: bolke-bharo-demo.mp4 (1920x1080, 30 fps, H.264 + AAC, loudness -16 LUFS, true peak -1.5 dBTP).
"""
import json, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
B = HERE / "build"
TL = json.loads((B / "timeline.json").read_text())
OUT = HERE / "bolke-bharo-demo.mp4"
FPS, TITLE, FADE = 30, 2.5, 0.4
DUR = json.loads((B / "tts" / "durations.json").read_text())
# closing card: N7, a pause, N8 (the Hindi sign-off), then a beat of silence
END_CUES = [("N7", 0.6), ("N8", 0.6 + DUR["N7"] + 0.7)]
END = END_CUES[-1][1] + DUR["N8"] + 1.8
MAX_TOTAL = 175.0  # 2:55 hard cap


def ff(*a):
    print("ffmpeg", " ".join(map(str, a))[:200], "...")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-stats", "-y", *map(str, a)], check=True)


# ---- 1. capture frames -> constant-frame-rate clip, cut to [start, end] ----
start, end = TL["start"], TL["end"]
frames = [f for f in TL["frames"]]
lines, prev = [], None
for i, fr in enumerate(frames):
    t = fr["t"]
    nxt = frames[i + 1]["t"] if i + 1 < len(frames) else end
    a, b = max(t, start), min(nxt, end)
    if b <= start or a >= end:
        if t < start: prev = fr
        continue
    if not lines and t > start:
        # The screencast only sends a frame when something changes, so the first one can arrive after start.
        # Hold the last frame before start if there is one, else stretch the first frame back to start,
        # so frame time and audio time stay locked together.
        if prev: lines += [f"file 'capture/{prev['f']}'", f"duration {t - start:.4f}"]
        else: a = start
    lines += [f"file 'capture/{fr['f']}'", f"duration {b - a:.4f}"]
lines.append(lines[-2])  # concat demuxer needs the last file repeated
(B / "frames.txt").write_text("\n".join(lines) + "\n")
app_len = end - start
ff("-f", "concat", "-safe", "0", "-i", B / "frames.txt", "-vf", f"fps={FPS},scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv",
   "-t", f"{app_len:.3f}", "-c:v", "libx264", "-crf", "16", "-preset", "medium", B / "app.mp4")

# ---- 2. caption overlays from the timeline marks ----
spans, open_ = [], {}
for m in TL["marks"]:
    w = m["what"]
    if w.startswith("cap+"): open_[w[4:]] = m["t"] - start
    elif w.startswith("cap-"): spans.append((w[4:], open_.pop(w[4:]), m["t"] - start))
inputs, chain, last = ["-i", B / "app.mp4"], "", "[0:v]"
for k, (cid, a, b) in enumerate(spans, 1):
    inputs += ["-loop", "1", "-t", f"{app_len:.3f}", "-i", B / "cards" / f"cap-{cid}.png"]
    nl = f"[v{k}]"
    chain += f"[{k}:v]format=rgba,fade=t=in:st={a:.2f}:d=0.25:alpha=1,fade=t=out:st={b - 0.25:.2f}:d=0.25:alpha=1[c{k}];"
    chain += f"{last}[c{k}]overlay=0:0:enable='between(t,{a:.2f},{b:.2f})'{nl};"
    last = nl
chain = chain.rstrip(";") if spans else "[0:v]null[v0]"
ff(*inputs, "-filter_complex", chain, "-map", last if spans else "[v0]", "-c:v", "libx264", "-crf", "16", "-preset", "medium",
   "-pix_fmt", "yuv420p", B / "app_cap.mp4")

# ---- 3. title + app + end, with short fades ----
for name, d in (("title", TITLE), ("end", END)):
    ff("-loop", "1", "-t", d, "-i", B / "cards" / f"{name}.png", "-vf",
       f"fps={FPS},format=yuv420p,fade=t=in:st=0:d={FADE},fade=t=out:st={d - FADE}:d={FADE}",
       "-c:v", "libx264", "-crf", "16", B / f"{name}.mp4")
ff("-i", B / "app_cap.mp4", "-vf", f"fade=t=in:st=0:d={FADE},fade=t=out:st={app_len - FADE:.3f}:d={FADE}",
   "-c:v", "libx264", "-crf", "16", B / "app_fade.mp4")
(B / "parts.txt").write_text("".join(f"file '{p}.mp4'\n" for p in ("title", "app_fade", "end")))
ff("-f", "concat", "-safe", "0", "-i", B / "parts.txt", "-c", "copy", B / "video.mp4")
total = TITLE + app_len + END
if total > MAX_TOTAL: sys.exit(f"too long: {total:.1f}s > {MAX_TOTAL}s")

# ---- 4. audio: every cue placed where the capture logged it ----
cues = [dict(c, at=TITLE + (c["t"] - start)) for c in TL["cues"]] + [{"id": i, "at": TITLE + app_len + o} for i, o in END_CUES]
ain, mix = [], ""
for k, c in enumerate(cues):
    at = c["at"]
    ain += ["-i", B / "tts" / f"{c['id']}.wav"]
    mix += f"[{k}:a]aresample=48000,adelay={int(at * 1000)}:all=1[a{k}];"
mix += "".join(f"[a{k}]" for k in range(len(cues))) + f"amix=inputs={len(cues)}:normalize=0:dropout_transition=0,apad,atrim=0:{total:.3f}[mix]"
ff(*ain, "-filter_complex", mix, "-map", "[mix]", "-ar", "48000", "-ac", "1", B / "mix_raw.wav")
# two-pass loudnorm to -16 LUFS
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", B / "mix_raw.wav", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
                    "-f", "null", "-"], capture_output=True, text=True).stderr
j = json.loads(r[r.rindex("{"): r.rindex("}") + 1])
ln = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
      f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
ff("-i", B / "mix_raw.wav", "-af", f"{ln},aresample=48000", "-ac", "2", B / "mix.wav")

# ---- 5. mux ----
ff("-i", B / "video.mp4", "-i", B / "mix.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
   "-shortest", "-movflags", "+faststart", OUT)
print(f"done {OUT} {total:.1f}s")
