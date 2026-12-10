import asyncio, json, os, edge_tts

BEATS = [
    ("01_cold_open",      "Meet Ramesh. He runs a small machine shop in Pune, and his biggest customer owes him six and a half lakh rupees.", "+18%"),
    ("02_mess",           "The proof is scattered across fifteen files: invoices, WhatsApp chats, bank statements. Chasing it costs more than he can afford.", "+18%"),
    ("03_product",        "DueProof reads every one of them,", "+10%"),
    ("04_owed",           "and works out exactly what the MSMED Act says he is owed, interest included.", "+6%"),
    ("05_trust",          "Every rupee links back to the line it came from.", "+4%"),
    ("06_leverage_intro", "And here is the leverage.", "+0%"),
    ("07_leverage_main",  "If the buyer still has not paid by thirty-first March, it loses its tax deduction for the year. That is one point three nine lakh rupees of extra tax, and DueProof puts it in the very first letter.", "+6%"),
    ("08_action",         "A WhatsApp reminder, three notices, a filing-ready pack.", "+0%"),
    ("09_why",            "The AI reads. The code decides.", "+0%"),
    ("10_end",            "DueProof.", "-4%"),
]

async def main():
    os.makedirs("video/out/vo", exist_ok=True)
    meta = {}
    for key, text, rate in BEATS:
        out_path = f"video/out/vo/{key}.mp3"
        comm = edge_tts.Communicate(text, "en-IN-PrabhatNeural", rate=rate, boundary="WordBoundary")
        words = []
        audio = bytearray()
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "offset_s": round(chunk["offset"] / 10_000_000, 3),
                    "dur_s": round(chunk["duration"] / 10_000_000, 3),
                    "text": chunk["text"],
                })
        with open(out_path, "wb") as f:
            f.write(audio)
        start_s = words[0]["offset_s"] if words else 0
        end_s = round(words[-1]["offset_s"] + words[-1]["dur_s"], 3) if words else 0
        print(f"{key:18s}: speak {end_s - start_s:.2f}s (start={start_s:.2f}s end={end_s:.2f}s)")
        meta[key] = {"text": text, "rate": rate, "start_s": start_s, "end_s": end_s, "words": words}
    with open("video/out/vo/timings.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

asyncio.run(main())
