import json
import math
import os
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FFMPEG = r"C:\Users\muhad\AppData\Local\Programs\ffmpeg\bin\ffmpeg.exe"
FFPROBE = r"C:\Users\muhad\AppData\Local\Programs\ffmpeg\bin\ffprobe.exe"

FPS = 30
DURATION_S = 88.0
TOTAL_FRAMES = int(FPS * DURATION_S)  # 2640
SR = 48000

RAW_DIR = Path("video/out/raw")
FRAMES_DIR = RAW_DIR / "frames"
ASSETS_DIR = Path("video/out/assets")
OVERLAYS_DIR = ASSETS_DIR / "overlays"
VO_DIR = Path("video/out/vo")
MUSIC_PATH = Path("video/out/music/amouth_untold.ogg")
OUT_DIR = Path("video/out")

# Voice placement timeline (seconds in final 88.0s video)
VO_TIMELINE = [
    ("01_cold_open", 0.20),
    ("02_mess", 7.80),
    ("03_product", 16.30),
    ("04_owed", 18.75),
    ("05_trust", 28.60),
    ("06_leverage_intro", 38.40),
    ("07_leverage_main", 41.20),
    ("08_action", 55.60),
    ("09_why", 68.50),
    ("10_end", 80.50),
]

CAPTION_CHUNKS = {
    "01_cold_open": [
        (0, 9, "Meet Ramesh. He runs a small machine shop in Pune,"),
        (10, 21, "and his biggest customer owes him six and a half lakh rupees."),
    ],
    "02_mess": [
        (0, 6, "The proof is scattered across fifteen files:"),
        (7, 11, "invoices, WhatsApp chats, bank statements."),
        (12, 19, "Chasing it costs more than he can afford."),
    ],
    "03_product": [
        (0, 5, "DueProof reads every one of them,"),
    ],
    "04_owed": [
        (0, 11, "and works out exactly what the MSMED Act says he is owed,"),
        (12, 13, "interest included."),
    ],
    "05_trust": [
        (0, 9, "Every rupee links back to the line it came from."),
    ],
    "06_leverage_intro": [
        (0, 4, "And here is the leverage."),
    ],
    "07_leverage_main": [
        (0, 9, "If the buyer still has not paid by thirty-first March,"),
        (10, 17, "it loses its tax deduction for the year."),
        (18, 28, "That is one point three nine lakh rupees of extra tax,"),
        (29, 37, "and DueProof puts it in the very first letter."),
    ],
    "08_action": [
        (0, 7, "A WhatsApp reminder, three notices, a filing-ready pack."),
    ],
    "09_why": [
        (0, 2, "The AI reads."),
        (3, 5, "The code decides."),
    ],
    "10_end": [
        (0, 0, "DueProof."),
    ],
}


def ease_out_cubic(p: float) -> float:
    p = max(0.0, min(1.0, p))
    return 1.0 - (1.0 - p) ** 3


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rect(r0, r1, t):
    return (
        lerp(r0[0], r1[0], t),
        lerp(r0[1], r1[1], t),
        lerp(r0[2], r1[2], t),
        lerp(r0[3], r1[3], t),
    )


def format_srt_ts(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, rem = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def decode_audio_f32(path: Path, max_sec: float | None = None) -> np.ndarray:
    cmd = [FFMPEG, "-loglevel", "error", "-i", str(path)]
    if max_sec is not None:
        cmd += ["-t", str(max_sec)]
    cmd += ["-ac", "2", "-ar", str(SR), "-f", "f32le", "pipe:1"]
    raw = subprocess.check_output(cmd)
    arr = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    return arr


def build_audio_and_srt(timings: dict):
    total_samples = int(DURATION_S * SR)
    voice_buf = np.zeros((total_samples, 2), dtype=np.float32)
    speech_intervals: list[tuple[float, float]] = []

    srt_entries = []
    idx = 1

    for key, vid_start in VO_TIMELINE:
        info = timings[key]
        lead_trim = max(0.0, info["start_s"] - 0.03)
        clip = decode_audio_f32(VO_DIR / f"{key}.mp3")
        trim_idx = int(lead_trim * SR)
        clip = clip[trim_idx:]
        # Normalize each spoken line cleanly to strong broadcast narration level
        peak = float(np.max(np.abs(clip)))
        if peak > 0:
            clip = clip * (0.78 / peak)

        dst_start = int(vid_start * SR)
        dst_end = min(total_samples, dst_start + len(clip))
        copy_len = dst_end - dst_start
        if copy_len > 0:
            # Tiny 12ms fade in/out on clip boundaries to avoid clicks
            fade_n = min(int(0.012 * SR), copy_len // 4)
            if fade_n > 0:
                clip[:fade_n] *= np.linspace(0, 1, fade_n, dtype=np.float32)[:, None]
                clip[copy_len - fade_n : copy_len] *= np.linspace(1, 0, fade_n, dtype=np.float32)[:, None]
            voice_buf[dst_start:dst_end] += clip[:copy_len]

        speech_end = vid_start + (info["end_s"] - lead_trim)
        speech_intervals.append((vid_start, speech_end))

        words = info["words"]
        chunks = CAPTION_CHUNKS[key]
        for ci, (w0, w1, label) in enumerate(chunks):
            c_start = vid_start + (words[w0]["offset_s"] - lead_trim)
            c_end = vid_start + (words[w1]["offset_s"] + words[w1]["dur_s"] - lead_trim) + 0.14
            srt_entries.append([c_start, c_end, label])

    # Clamp adjacent SRT cues globally so captions never overlap
    for j in range(len(srt_entries) - 1):
        if srt_entries[j][1] >= srt_entries[j + 1][0] - 0.03:
            srt_entries[j][1] = max(srt_entries[j][0] + 0.15, srt_entries[j + 1][0] - 0.03)

    srt_text = "\n".join(
        f"{k}\n{format_srt_ts(s)} --> {format_srt_ts(e)}\n{lbl}\n"
        for k, (s, e, lbl) in enumerate(srt_entries, start=1)
    )
    srt_path = OUT_DIR / "captions.srt"
    srt_path.write_text(srt_text, encoding="utf-8")

    # Music bed: calm & building, ducked cleanly under voice, lifting at 31 Mar moment (38-55s), resolving 80-88s
    music = decode_audio_f32(MUSIC_PATH, max_sec=DURATION_S + 2.0)[:total_samples]
    t_axis = np.linspace(0.0, DURATION_S, total_samples, endpoint=False, dtype=np.float32)

    # Base music curve in linear gain
    # Start warm (-17 dB ~ 0.14), calm through mess/product, lift at Moment (43-55s) and Resolve (80-84s)
    env = np.full(total_samples, 0.14, dtype=np.float32)
    # Build gently into the Moment (38s..45s -> 0.22)
    m_lift = np.clip((t_axis - 38.0) / 7.0, 0.0, 1.0)
    env = env + 0.08 * m_lift
    # Resolving drop softly into Why & End Card, fade completely across 83.0..88.0s
    m_fade = np.where(t_axis >= 82.8, np.clip(1.0 - (t_axis - 82.8) / 5.1, 0.0, 1.0), 1.0)
    # Cosine taper at start & end
    fade_in = np.where(t_axis < 1.2, t_axis / 1.2, 1.0).astype(np.float32)
    env = env * fade_in * (m_fade ** 1.4)

    # Smooth ducking mask wherever speech occurs (ramp 280ms down, 450ms recovery)
    duck = np.ones(total_samples, dtype=np.float32)
    for s0, s1 in speech_intervals:
        a = max(0, int((s0 - 0.25) * SR))
        b = min(total_samples, int((s1 + 0.35) * SR))
        # Apply smooth envelope dip from 1.0 down to 0.34
        len_seg = b - a
        if len_seg > 0:
            win = np.full(len_seg, 0.34, dtype=np.float32)
            r_in = min(int(0.25 * SR), len_seg // 2)
            r_out = min(int(0.35 * SR), len_seg // 2)
            if r_in > 0:
                win[:r_in] = np.linspace(1.0, 0.34, r_in, dtype=np.float32)
            if r_out > 0:
                win[-r_out:] = np.linspace(0.34, 1.0, r_out, dtype=np.float32)
            duck[a:b] = np.minimum(duck[a:b], win)

    mix = voice_buf + music * (env * duck)[:, None]
    # Ensure peak strictly below -1.0 dBFS (target max peak ~ -2.0 dBFS = 0.794)
    mix = np.tanh(mix / 0.85) * 0.78

    pcm16 = np.clip(mix * 32767.0, -32767, 32767).astype("<i2")
    wav_path = OUT_DIR / "audio_mix.wav"
    cmd = [
        FFMPEG,
        "-loglevel",
        "error",
        "-y",
        "-f",
        "s16le",
        "-ar",
        str(SR),
        "-ac",
        "2",
        "-i",
        "pipe:0",
        str(wav_path),
    ]
    subprocess.run(cmd, input=pcm16.tobytes(), check=True)
    print("Built captions.srt and audio_mix.wav")


class FrameLoader:
    def __init__(self, cap_frames: int):
        self.cap_frames = cap_frames
        self.cache: dict[int, Image.Image] = {}

    def get(self, cap_sec: float) -> Image.Image:
        idx = int(round(cap_sec * 25)) + 1
        idx = max(1, min(self.cap_frames, idx))
        if idx not in self.cache:
            if len(self.cache) > 120:
                # FIFO trim
                for k in list(self.cache.keys())[:60]:
                    del self.cache[k]
            img = Image.open(FRAMES_DIR / f"cap_{idx:04d}.png").convert("RGB")
            self.cache[idx] = img
        return self.cache[idx]


def crop_zoom(src: Image.Image, rect, out_w: int, out_h: int) -> Image.Image:
    x0, y0, x1, y1 = rect
    rw = x1 - x0
    rh = y1 - y0
    # Subpixel affine transform maps output pixel -> source pixel accurately
    sx = rw / out_w
    sy = rh / out_h
    return src.transform(
        (out_w, out_h),
        Image.Transform.AFFINE,
        (sx, 0.0, x0, 0.0, sy, y0),
        resample=Image.Resampling.BICUBIC,
    )


def blend_images(a: Image.Image, b: Image.Image, p: float) -> Image.Image:
    p = max(0.0, min(1.0, p))
    if p <= 0.0:
        return a.copy()
    if p >= 1.0:
        return b.copy()
    return Image.blend(a, b, p)


def map_source_time(t: float, ev: dict[str, float]) -> tuple[str, float]:
    """Return logical scene key and capture.webm timestamp in seconds for output time t."""
    if t < 7.50:
        return "cold", 0.0
    if t < 15.80:
        return "mess", 0.0
    if t < 17.05:
        # Hero screen + cursor pause + click on "Load demo case"
        src = ev["clickedLoadDemo"] / 1000.0 - 1.35 + (t - 15.80)
        return "product_hero", src
    if t < 18.80:
        # Processing view ("X of 15 read" advancing -> 15 of 15 + timer)
        src = ev["processingMid"] / 1000.0 - 0.10 + (t - 17.05) * 0.65
        return "product_proc", src
    if t < 23.40:
        # Recoverable summary hold
        s0 = ev["workbenchLoaded"] / 1000.0 + 0.15
        s1 = ev["summaryHoldEnd"] / 1000.0 - 0.2
        p = (t - 18.80) / 4.60
        return "owed_recoverable", min(s1, s0 + p * (s1 - s0) * 0.5)
    if t < 28.00:
        # Interest summary hold
        s0 = ev["workbenchLoaded"] / 1000.0 + 2.4
        s1 = ev["summaryHoldEnd"] / 1000.0 - 0.1
        p = (t - 23.40) / 4.60
        return "owed_interest", min(s1, s0 + p * (s1 - s0))
    if t < 38.00:
        # Provenance drawer open -> INV-104 detail hold
        s0 = ev["openedSummaryInterest"] / 1000.0 - 0.70
        s1 = ev["openedInvoice104"] / 1000.0 + 4.80
        if t < 32.80:
            # Play live drawer click transitions closely 1:1
            src = min(ev["openedInvoice104"] / 1000.0 + 1.0, s0 + (t - 28.00) * 1.15)
        else:
            # Hold steady on complete INV-104 table + 4 quoted sources
            src = min(s1, ev["openedInvoice104"] / 1000.0 + 1.2 + (t - 32.80) * 0.6)
        return "trust", src
    if t < 55.00:
        # The Moment: 38.0-38.8 reset/hold at today -> 38.8-44.14 live drag across 31 Mar 2027 -> 44.14-55.0 hold on ₹1,39,149.18
        today_s = ev["sliderAtToday"] / 1000.0
        cliff_s = ev["sliderCrossedCliff"] / 1000.0
        hold_s = ev["momentHoldEnd"] / 1000.0
        if t < 38.80:
            return "moment_pre", today_s
        if t < 44.14:
            p = (t - 38.80) / (44.14 - 38.80)
            return "moment_drag", today_s + p * (cliff_s - today_s)
        p = (t - 44.14) / (55.00 - 44.14)
        return "moment_post", min(hold_s - 0.1, cliff_s + p * (hold_s - cliff_s) * 0.85)
    if t < 59.30:
        # WhatsApp copy
        s0 = ev["clickedWhatsApp"] / 1000.0 - 1.50
        src = s0 + (t - 55.00) * 0.90
        return "action_wa", src
    if t < 63.60:
        # Open letter 1
        s0 = ev["clickedOpenLetter1"] / 1000.0 - 0.75
        src = s0 + (t - 59.30) * 0.92
        return "action_letter", src
    if t < 68.00:
        # Export recovery pack modal
        s0 = ev["clickedExportPack"] / 1000.0 - 0.75
        src = min(63.35, s0 + (t - 63.60) * 0.95)
        return "action_export", src
    if t < 80.00:
        return "why", 0.0
    return "end", 0.0


def load_static_assets():
    assets = {"landscape": {}, "vertical": {}, "overlays": {}}
    for mode in ("landscape", "vertical"):
        d = ASSETS_DIR / mode
        for name in (
            "scene1_cold_line1.png",
            "scene1_cold_both.png",
            "scene8_why_1.png",
            "scene8_why_2.png",
            "scene8_why_3.png",
            "scene9_end.png",
        ):
            assets[mode][Path(name).stem] = Image.open(d / name).convert("RGB")
        mess_dir = d / "mess_frames"
        assets[mode]["mess"] = [
            Image.open(mess_dir / f"frame_{i:04d}.png").convert("RGB") for i in range(96)
        ]
    for p in OVERLAYS_DIR.glob("*.png"):
        assets["overlays"][p.name] = Image.open(p).convert("RGBA")
    return assets


def paste_rgba(base: Image.Image, ov: Image.Image, pos: tuple[int, int]):
    base.paste(ov, pos, ov)


def render_landscape(loader: FrameLoader, assets: dict, ev: dict[str, float]):
    final_mp4 = OUT_DIR / "dueproof-1080p.mp4"
    style = (
        "FontName=Segoe UI,FontSize=15,Bold=0,"
        "PrimaryColour=&H00FFFFFF,OutlineColour=&H142A170F,BackColour=&H142A170F,"
        "BorderStyle=4,Outline=1,Shadow=0,MarginV=24,Alignment=2"
    )
    cmd = [
        FFMPEG,
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        "1920x1080",
        "-r",
        str(FPS),
        "-i",
        "pipe:0",
        "-i",
        str(OUT_DIR / "audio_mix.wav"),
        "-vf",
        f"subtitles=video/out/captions.srt:force_style='{style}'",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-shortest",
        str(final_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    la = assets["landscape"]
    ov = assets["overlays"]
    prev_end_frame = None
    last_cache_key = None
    last_bytes = b""

    for fi in range(TOTAL_FRAMES):
        t = fi / FPS
        scene, src_t = map_source_time(t, ev)
        cap_idx = max(1, min(loader.cap_frames, int(round(src_t * 25)) + 1))

        if scene == "cold":
            if t < 1.85:
                cache_key = ("cold1",)
                frame_fn = lambda: la["scene1_cold_line1"].copy()
            elif t < 2.35:
                cache_key = None
                frame_fn = lambda: blend_images(
                    la["scene1_cold_line1"],
                    la["scene1_cold_both"],
                    ease_out_cubic((t - 1.85) / 0.50),
                )
            else:
                cache_key = ("cold2",)
                frame_fn = lambda: la["scene1_cold_both"].copy()
        elif scene == "mess":
            p = max(0.0, min(1.0, (t - 7.50) / 3.20))
            m_idx = min(95, int(round(p * 95)))
            cache_key = ("mess", m_idx)
            frame_fn = lambda: la["mess"][m_idx].copy()
        elif scene == "product_hero":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 15.80) / 0.85)
            rect = lerp_rect((0, 0, 1920, 1080), (0, 60, 1440, 870), z)
            cache_key = ("hero", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_3_product.png"], (1020, 740)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "product_proc":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 17.05) / 0.65)
            rect = lerp_rect((0, 0, 1920, 1080), (0, 0, 1600, 900), z)
            cache_key = ("proc", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_3_product.png"], (1120, 200)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "owed_recoverable":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 18.80) / 0.80)
            rect = lerp_rect((0, 0, 1920, 1080), (1106, 44, 1920, 502), z)
            cache_key = ("owed_rec", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_4a_recoverable.png"], (80, 620)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "owed_interest":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 23.40) / 0.85)
            rect = lerp_rect((1106, 44, 1920, 502), (292, 0, 1920, 916), z)
            cache_key = ("owed_int", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_4b_interest.png"], (980, 315)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "trust":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 28.00) / 0.90)
            rect = lerp_rect((292, 0, 1920, 916), (0, 0, 1920, 1080), z)
            cache_key = ("trust", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_5_trust.png"], (80, 720)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene in ("moment_pre", "moment_drag", "moment_post"):
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 38.00) / 0.85)
            rect = lerp_rect((0, 0, 1920, 1080), (260, 144, 1920, 1078), z)
            okey = (
                "callout_6a_leverage.png"
                if t < 41.00
                else ("callout_6b_cliff.png" if t < 47.60 else "callout_6c_tax.png")
            )
            cache_key = ("moment", cap_idx, okey, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov[okey], (980, 130)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "action_wa":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 55.00) / 0.70)
            rect = lerp_rect((260, 144, 1920, 1078), (1096, 460, 1916, 921), z)
            cache_key = ("act_wa", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_7_action.png"], (60, 16)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "action_letter":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 59.30) / 0.65)
            rect = lerp_rect((1096, 460, 1916, 921), (200, 135, 1880, 1080), z)
            cache_key = ("act_let", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: (
                lambda f: (paste_rgba(f, ov["callout_7_action.png"], (1020, 220)), f)[1]
            )(crop_zoom(raw, rect, 1920, 1080))
        elif scene == "action_export":
            raw = loader.get(src_t)
            if t < 64.55:
                z = ease_out_cubic((t - 63.60) / 0.55)
                rect = lerp_rect((200, 135, 1880, 1080), (240, 0, 1920, 945), z)
            else:
                z = ease_out_cubic((t - 64.55) / 0.85)
                rect = lerp_rect((240, 0, 1920, 945), (0, 140, 1600, 1040), z)
            cache_key = ("act_exp", cap_idx, tuple(round(v, 2) for v in rect))
            def make_exp():
                f = crop_zoom(raw, rect, 1920, 1080)
                paste_rgba(f, ov["callout_7_action.png"], (40, 720))
                return f
            frame_fn = make_exp
        elif scene == "why":
            if t < 72.00:
                p = ease_out_cubic((t - 68.00) / 0.45)
                cache_key = ("why1",) if p >= 1.0 else None
                base = prev_end_frame or la["scene8_why_1"]
                frame_fn = lambda: blend_images(base, la["scene8_why_1"], p)
            elif t < 76.00:
                p = ease_out_cubic((t - 72.00) / 0.40)
                cache_key = ("why2",) if p >= 1.0 else None
                frame_fn = lambda: blend_images(la["scene8_why_1"], la["scene8_why_2"], p)
            else:
                p = ease_out_cubic((t - 76.00) / 0.40)
                cache_key = ("why3",) if p >= 1.0 else None
                frame_fn = lambda: blend_images(la["scene8_why_2"], la["scene8_why_3"], p)
        else:
            p = ease_out_cubic((t - 80.00) / 0.50)
            cache_key = ("end",) if p >= 1.0 else None
            frame_fn = lambda: blend_images(la["scene8_why_3"], la["scene9_end"], p)

        if cache_key is not None and cache_key == last_cache_key:
            proc.stdin.write(last_bytes)
        else:
            f = frame_fn()
            if scene == "action_export" and t >= 67.60:
                prev_end_frame = f
            last_bytes = f.tobytes()
            last_cache_key = cache_key
            proc.stdin.write(last_bytes)

        if fi % 300 == 0:
            print(f"[landscape] frame {fi}/{TOTAL_FRAMES} ({t:.1f}s)", flush=True)

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg landscape encode exited {rc}")
    print("Built", final_mp4, flush=True)


def make_vertical_stage(
    va: dict,
    ov: dict,
    header_key: str,
    cards: list[tuple[Image.Image, tuple[int, int, int, int], int, int]],
) -> Image.Image:
    """Compose a 1080x1920 vertical frame on --canvas (#F8FAFC) with crisp hairline cards & header."""
    canvas = Image.new("RGB", (1080, 1920), (248, 250, 252))
    paste_rgba(canvas, ov[f"v_{header_key}"], (50, 84))
    draw = ImageDraw.Draw(canvas)
    for src_img, rect, dest_y, dest_w in cards:
        x0, y0, x1, y1 = rect
        aspect = (y1 - y0) / (x1 - x0)
        dest_h = int(round(dest_w * aspect))
        dest_x = (1080 - dest_w) // 2
        patch = crop_zoom(src_img, rect, dest_w, dest_h)
        canvas.paste(patch, (dest_x, dest_y))
        draw.rectangle(
            [dest_x, dest_y, dest_x + dest_w - 1, dest_y + dest_h - 1],
            outline=(203, 213, 225),
            width=2,
        )
    return canvas


def render_vertical(loader: FrameLoader, assets: dict, ev: dict[str, float]):
    final_mp4 = OUT_DIR / "dueproof-vertical.mp4"
    style = (
        "FontName=Segoe UI,FontSize=12,Bold=0,"
        "PrimaryColour=&H00FFFFFF,OutlineColour=&H142A170F,BackColour=&H142A170F,"
        "BorderStyle=4,Outline=1,Shadow=0,MarginV=34,MarginL=24,MarginR=24,Alignment=2"
    )
    cmd = [
        FFMPEG,
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        "1080x1920",
        "-r",
        str(FPS),
        "-i",
        "pipe:0",
        "-i",
        str(OUT_DIR / "audio_mix.wav"),
        "-vf",
        f"subtitles=video/out/captions.srt:force_style='{style}'",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-shortest",
        str(final_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    va = assets["vertical"]
    ov = assets["overlays"]
    prev_end_frame = None
    last_cache_key = None
    last_bytes = b""

    for fi in range(TOTAL_FRAMES):
        t = fi / FPS
        scene, src_t = map_source_time(t, ev)
        cap_idx = max(1, min(loader.cap_frames, int(round(src_t * 25)) + 1))

        if scene == "cold":
            if t < 1.85:
                cache_key = ("cold1",)
                frame_fn = lambda: va["scene1_cold_line1"].copy()
            elif t < 2.35:
                cache_key = None
                frame_fn = lambda: blend_images(
                    va["scene1_cold_line1"],
                    va["scene1_cold_both"],
                    ease_out_cubic((t - 1.85) / 0.50),
                )
            else:
                cache_key = ("cold2",)
                frame_fn = lambda: va["scene1_cold_both"].copy()
        elif scene == "mess":
            p = max(0.0, min(1.0, (t - 7.50) / 3.20))
            m_idx = min(95, int(round(p * 95)))
            cache_key = ("mess", m_idx)
            frame_fn = lambda: va["mess"][m_idx].copy()
        elif scene == "product_hero":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 15.80) / 0.70)
            rect = lerp_rect((100, 120, 960, 880), (160, 180, 900, 820), z)
            cache_key = ("hero", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_3_product.png", [(raw, rect, 380, 1000)])
        elif scene == "product_proc":
            raw = loader.get(src_t)
            rect = (290, 50, 945, 670)
            cache_key = ("proc", cap_idx)
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_3_product.png", [(raw, rect, 380, 1000)])
        elif scene == "owed_recoverable":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 18.80) / 0.80)
            rect = lerp_rect((1090, 48, 1914, 210), (1106, 52, 1916, 195), z)
            cache_key = ("owed_rec", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: make_vertical_stage(
                va, ov, "callout_4a_recoverable.png", [(raw, rect, 480, 1000)]
            )
        elif scene == "owed_interest":
            raw = loader.get(src_t)
            z = ease_out_cubic((t - 23.40) / 0.80)
            rect = lerp_rect((660, 52, 1140, 160), (662, 54, 1106, 136), z)
            cache_key = ("owed_int", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: make_vertical_stage(
                va, ov, "callout_4b_interest.png", [(raw, rect, 500, 980)]
            )
        elif scene == "trust":
            raw = loader.get(src_t)
            if t < 31.20:
                rect = (1490, 0, 1920, 540)
            else:
                z = ease_out_cubic((t - 31.20) / 1.40)
                rect = lerp_rect((1490, 0, 1920, 540), (1490, 440, 1920, 1076), z)
            cache_key = ("trust", cap_idx, tuple(round(v, 2) for v in rect))
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_5_trust.png", [(raw, rect, 355, 860)])
        elif scene in ("moment_pre", "moment_drag", "moment_post"):
            raw = loader.get(src_t)
            hkey = (
                "callout_6a_leverage.png"
                if t < 41.00
                else ("callout_6b_cliff.png" if t < 47.60 else "callout_6c_tax.png")
            )
            kpi_rect = (304, 236, 1075, 412)
            if t < 39.20:
                slider_rect = (310, 405, 1120, 515)
            elif t < 44.14:
                p = ease_out_cubic((t - 39.20) / (44.14 - 39.20))
                slider_rect = lerp_rect((310, 405, 1120, 515), (1080, 405, 1890, 515), p)
            else:
                slider_rect = (1080, 405, 1890, 515)
            cost_rect = (304, 553, 1090, 973)
            cache_key = ("moment", cap_idx, hkey, tuple(round(v, 2) for v in slider_rect))
            frame_fn = lambda: make_vertical_stage(
                va,
                ov,
                hkey,
                [
                    (raw, kpi_rect, 365, 1000),
                    (raw, slider_rect, 622, 1000),
                    (raw, cost_rect, 782, 1000),
                ],
            )
        elif scene == "action_wa":
            raw = loader.get(src_t)
            rect = (1112, 553, 1896, 973)
            cache_key = ("act_wa", cap_idx)
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_7_action.png", [(raw, rect, 400, 1000)])
        elif scene == "action_letter":
            raw = loader.get(src_t)
            rect = (290, 225, 1175, 1060)
            cache_key = ("act_let", cap_idx)
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_7_action.png", [(raw, rect, 360, 960)])
        elif scene == "action_export":
            raw = loader.get(src_t)
            rect = (690, 290, 1230, 795)
            cache_key = ("act_exp", cap_idx)
            frame_fn = lambda: make_vertical_stage(va, ov, "callout_7_action.png", [(raw, rect, 380, 960)])
        elif scene == "why":
            if t < 72.00:
                p = ease_out_cubic((t - 68.00) / 0.45)
                cache_key = ("why1",) if p >= 1.0 else None
                base = prev_end_frame or va["scene8_why_1"]
                frame_fn = lambda: blend_images(base, va["scene8_why_1"], p)
            elif t < 76.00:
                p = ease_out_cubic((t - 72.00) / 0.40)
                cache_key = ("why2",) if p >= 1.0 else None
                frame_fn = lambda: blend_images(va["scene8_why_1"], va["scene8_why_2"], p)
            else:
                p = ease_out_cubic((t - 76.00) / 0.40)
                cache_key = ("why3",) if p >= 1.0 else None
                frame_fn = lambda: blend_images(va["scene8_why_2"], va["scene8_why_3"], p)
        else:
            p = ease_out_cubic((t - 80.00) / 0.50)
            cache_key = ("end",) if p >= 1.0 else None
            frame_fn = lambda: blend_images(va["scene8_why_3"], va["scene9_end"], p)

        if cache_key is not None and cache_key == last_cache_key:
            proc.stdin.write(last_bytes)
        else:
            f = frame_fn()
            if scene == "action_export" and t >= 67.60:
                prev_end_frame = f
            last_bytes = f.tobytes()
            last_cache_key = cache_key
            proc.stdin.write(last_bytes)

        if fi % 300 == 0:
            print(f"[vertical] frame {fi}/{TOTAL_FRAMES} ({t:.1f}s)", flush=True)

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg vertical encode exited {rc}")
    print("Built", final_mp4, flush=True)


def main():
    timings = json.loads((VO_DIR / "timings.json").read_text(encoding="utf-8"))
    cap_meta = json.loads((RAW_DIR / "capture-events.json").read_text(encoding="utf-8"))
    ev = cap_meta["events"]
    cap_frames = len(list(FRAMES_DIR.glob("cap_*.png")))
    print(f"Loaded {cap_frames} capture frames; composing {TOTAL_FRAMES} output frames ({DURATION_S}s @ {FPS}fps)")

    build_audio_and_srt(timings)
    assets = load_static_assets()
    loader = FrameLoader(cap_frames)

    render_landscape(loader, assets, ev)
    render_vertical(loader, assets, ev)


if __name__ == "__main__":
    main()
