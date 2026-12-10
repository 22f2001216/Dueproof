import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT_DIR = path.resolve("video/out/assets");
const DEMO_PACK_DIR = path.resolve("demo-pack");

function loadNextFontCss(): string {
  const cssDir = path.resolve(".next/static/chunks");
  const mediaDir = path.resolve(".next/static/media");
  if (!fs.existsSync(cssDir)) return "";
  const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith(".css"));
  const blocks: string[] = [];
  for (const file of cssFiles) {
    const raw = fs.readFileSync(path.join(cssDir, file), "utf8");
    const matches = raw.match(/@font-face\{[^}]+\}/g) ?? [];
    for (const m of matches) {
      if (m.includes("Plus Jakarta Sans") || m.includes("JetBrains Mono")) {
        const rewritten = m.replace(/\.\.\/media\/([a-zA-Z0-9._-]+)/g, (_full, name) => {
          const abs = path.join(mediaDir, name).replace(/\\/g, "/");
          return `file:///${abs}`;
        });
        blocks.push(rewritten);
      }
    }
  }
  return blocks.join("\n");
}

function getDocMeta(filename: string): { tag: string; tone: string } {
  const lower = filename.toLowerCase();
  if (lower.includes("udyam")) return { tag: "Udyam cert", tone: "#15803D" };
  if (lower.includes("_po")) return { tag: "Purchase order", tone: "#1E3A8A" };
  if (lower.includes("_inv_")) return { tag: "Tax invoice", tone: "#1E3A8A" };
  if (lower.includes("_lr_")) return { tag: "Lorry receipt", tone: "#B45309" };
  if (lower.includes("_dc_")) return { tag: "Delivery challan", tone: "#1E3A8A" };
  if (lower.endsWith(".csv")) return { tag: "Bank statement CSV", tone: "#0F172A" };
  if (lower.endsWith(".eml")) return { tag: "Email thread", tone: "#475569" };
  if (lower.includes("whatsapp")) return { tag: "WhatsApp chat", tone: "#15803D" };
  return { tag: "Document", tone: "#475569" };
}

function baseStyles(fontCss: string): string {
  return `
    ${fontCss}
    :root {
      --canvas: #F8FAFC;
      --surface: #FFFFFF;
      --surface-subtle: #F1F5F9;
      --hairline: #E2E8F0;
      --hairline-strong: #CBD5E1;
      --ink: #0F172A;
      --ink-muted: #475569;
      --ink-faint: #64748B;
      --authority: #1E3A8A;
      --authority-tint: #EFF6FF;
      --overdue: #BE123C;
      --overdue-tint: #FFF1F2;
      --cleared: #15803D;
      --cleared-tint: #F0FDF4;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      color: var(--ink);
      -webkit-font-smoothing: antialiased;
    }
    .font-data {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }
  `;
}

function logoSvg(size = 44): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="1.5" y="1.5" width="25" height="25" rx="6" fill="#FFFFFF" stroke="#1E3A8A" stroke-width="2" />
    <path d="M8.5 14.5L12.2 18.2L19.5 10.2" stroke="#1E3A8A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

async function renderHtml(
  page: import("playwright").Page,
  width: number,
  height: number,
  fontCss: string,
  bodyHtml: string,
  outPath: string,
  transparent = false,
  bg = "#F8FAFC"
): Promise<void> {
  await page.setViewportSize({ width, height });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseStyles(fontCss)}
    body { background: ${transparent ? "transparent" : bg}; overflow: hidden; }
  </style></head><body>${bodyHtml}</body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForFunction(() => document.fonts.ready);
  await page.screenshot({ path: outPath, omitBackground: transparent });
}

function buildColdOpenHtml(
  fontCss: string,
  w: number,
  h: number,
  step: "line1" | "both"
): string {
  const isVert = h > w;
  const padX = isVert ? 76 : 160;
  const h1Size = isVert ? 56 : 62;
  const subSize = isVert ? 38 : 42;
  const line2Opacity = step === "both" ? "1" : "0";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseStyles(fontCss)}
    body { background: #F8FAFC; }
  </style></head><body>
    <div style="width:${w}px;height:${h}px;padding:${isVert ? "160px 76px 260px" : "80px 160px 150px"};display:flex;flex-direction:column;justify-content:center;">
      <div style="max-width:${w - padX * 2}px;">
        <div style="display:inline-flex;align-items:center;gap:10px;padding:7px 14px;border-radius:6px;border:1px solid #CBD5E1;background:#FFFFFF;font-size:${isVert ? 20 : 18}px;font-weight:500;color:#475569;margin-bottom:36px;">
          Pune, Maharashtra
        </div>
        <h1 style="font-size:${h1Size}px;line-height:1.14;letter-spacing:-0.025em;font-weight:600;color:#0F172A;">
          Meet Ramesh. He runs a 12-person machine shop in Pune.
        </h1>
        <p style="margin-top:34px;font-size:${subSize}px;line-height:1.3;font-weight:500;color:#334155;opacity:${line2Opacity};">
          His biggest customer owes him <span class="font-data" style="color:#BE123C;font-weight:600;">₹6,52,400.00</span>. Months overdue.
        </p>
        <p style="margin-top:44px;font-size:${isVert ? 20 : 18}px;line-height:1.4;color:#64748B;opacity:${line2Opacity};">
          Illustrative case, synthetic documents.
        </p>
      </div>
    </div>
  </body></html>`;
}

function buildMessCardsConfig(files: string[], isVert: boolean) {
  // Deterministic messy desk scatter without ugly clipping
  const spotsLandscape = [
    { x: 140, y: 295, rot: -5.5 },
    { x: 520, y: 255, rot: 3.2 },
    { x: 960, y: 270, rot: -2.8 },
    { x: 1360, y: 290, rot: 4.8 },
    { x: 230, y: 425, rot: 4.1 },
    { x: 640, y: 390, rot: -4.2 },
    { x: 1090, y: 405, rot: 2.5 },
    { x: 1430, y: 430, rot: -5.0 },
    { x: 180, y: 560, rot: -3.4 },
    { x: 580, y: 545, rot: 5.2 },
    { x: 980, y: 530, rot: -2.1 },
    { x: 1380, y: 565, rot: 3.6 },
    { x: 350, y: 690, rot: 2.2 },
    { x: 810, y: 675, rot: -4.6 },
    { x: 1240, y: 695, rot: 4.0 },
  ];
  const spotsVertical = [
    { x: 75, y: 430, rot: -4.5 },
    { x: 515, y: 410, rot: 3.8 },
    { x: 120, y: 545, rot: 3.2 },
    { x: 545, y: 565, rot: -3.9 },
    { x: 80, y: 685, rot: -2.6 },
    { x: 505, y: 695, rot: 4.6 },
    { x: 145, y: 815, rot: 4.1 },
    { x: 555, y: 830, rot: -4.8 },
    { x: 75, y: 950, rot: -3.2 },
    { x: 510, y: 970, rot: 2.9 },
    { x: 130, y: 1095, rot: 3.5 },
    { x: 545, y: 1105, rot: -4.1 },
    { x: 95, y: 1235, rot: -2.4 },
    { x: 525, y: 1245, rot: 4.3 },
    { x: 295, y: 1375, rot: -2.0 },
  ];
  const spots = isVert ? spotsVertical : spotsLandscape;
  return files.map((name, i) => ({
    name,
    ...getDocMeta(name),
    spot: spots[i % spots.length],
    delayRatio: i * 0.048,
  }));
}

function buildWhyCardHtml(fontCss: string, w: number, h: number, count: number): string {
  const isVert = h > w;
  const lines = [
    { text: "The AI reads. The code decides.", strong: true },
    { text: "93 tests, checked to the paisa.", strong: false },
    { text: "Every figure has a source.", strong: false },
  ];
  const padX = isVert ? 80 : 200;
  const fSize = isVert ? 48 : 54;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseStyles(fontCss)}
    body { background: #F8FAFC; }
  </style></head><body>
    <div style="width:${w}px;height:${h}px;padding:${isVert ? "200px 80px 300px" : "100px 200px 160px"};display:flex;flex-direction:column;justify-content:center;">
      <div style="max-width:${w - padX * 2}px;display:flex;flex-direction:column;gap:${isVert ? 38 : 34}px;">
        ${lines
          .map((item, idx) => {
            const visible = idx < count;
            return `<div style="display:flex;align-items:baseline;gap:20px;opacity:${visible ? 1 : 0};">
              <span class="font-data" style="font-size:20px;font-weight:600;color:${idx === 0 ? "#1E3A8A" : "#64748B"};">0${idx + 1}</span>
              <span style="font-size:${fSize}px;line-height:1.18;letter-spacing:-0.02em;font-weight:${item.strong ? 600 : 500};color:${idx === 0 ? "#0F172A" : "#1E293B"};">${item.text}</span>
            </div>`;
          })
          .join("")}
      </div>
    </div>
  </body></html>`;
}

function buildEndCardHtml(fontCss: string, w: number, h: number): string {
  const isVert = h > w;
  const padX = isVert ? 80 : 180;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseStyles(fontCss)}
    body { background: #F8FAFC; }
  </style></head><body>
    <div style="width:${w}px;height:${h}px;padding:${isVert ? "180px 80px 280px" : "90px 180px 150px"};display:flex;flex-direction:column;justify-content:center;">
      <div style="max-width:${w - padX * 2}px;">
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:36px;">
          ${logoSvg(isVert ? 54 : 52)}
          <span style="font-size:${isVert ? 42 : 40}px;font-weight:600;letter-spacing:-0.02em;color:#0F172A;">DueProof</span>
        </div>
        <h1 style="font-size:${isVert ? 54 : 60}px;line-height:1.14;letter-spacing:-0.025em;font-weight:600;color:#0F172A;">
          Get paid what the law already says you are owed.
        </h1>
        <div style="margin-top:42px;display:inline-flex;align-items:center;padding:12px 20px;border-radius:8px;border:1px solid #CBD5E1;background:#FFFFFF;">
          <span class="font-data" style="font-size:${isVert ? 24 : 22}px;font-weight:500;color:#1E3A8A;">github.com/22f2001216/Dueproof</span>
        </div>
        <p style="margin-top:44px;font-size:${isVert ? 20 : 18}px;color:#64748B;">
          Evidence preparation tool. Not legal advice.
        </p>
      </div>
    </div>
  </body></html>`;
}

function calloutPillHtml(
  eyebrow: string,
  headlineHtml: string,
  accent: "authority" | "overdue" | "cleared" = "authority",
  maxWidth = 740
): string {
  const accentColor =
    accent === "overdue" ? "#BE123C" : accent === "cleared" ? "#15803D" : "#1E3A8A";
  const accentBg =
    accent === "overdue" ? "#FFF1F2" : accent === "cleared" ? "#F0FDF4" : "#EFF6FF";
  return `<div style="display:inline-flex;flex-direction:column;gap:8px;max-width:${maxWidth}px;padding:18px 24px;border-radius:10px;border:1px solid #CBD5E1;border-left:4px solid ${accentColor};background:#FFFFFF;">
    <div style="display:inline-flex;align-items:center;width:fit-content;padding:3px 10px;border-radius:4px;background:${accentBg};font-size:13px;font-weight:600;color:${accentColor};">${eyebrow}</div>
    <div style="font-size:26px;line-height:1.32;font-weight:600;letter-spacing:-0.015em;color:#0F172A;">${headlineHtml}</div>
  </div>`;
}

async function renderMessFrames(
  page: import("playwright").Page,
  fontCss: string,
  files: string[],
  w: number,
  h: number,
  outDir: string
): Promise<void> {
  fs.mkdirSync(outDir, { recursive: true });
  const isVert = h > w;
  const items = buildMessCardsConfig(files, isVert);
  const frameCount = 96; // 3.2s of smooth ease-out landing at 30fps

  await page.setViewportSize({ width: w, height: h });
  const cardW = isVert ? 420 : 410;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseStyles(fontCss)}
    body { background: #F8FAFC; }
    .card {
      position: absolute;
      width: ${cardW}px;
      padding: 14px 16px;
      border-radius: 8px;
      border: 1px solid #CBD5E1;
      background: #FFFFFF;
      transform-origin: center center;
    }
  </style></head><body>
    <div style="width:${w}px;height:${h}px;position:relative;overflow:hidden;">
      <div style="position:absolute;top:${isVert ? 92 : 68}px;left:${isVert ? 68 : 110}px;right:${isVert ? 68 : 110}px;">
        <h2 style="font-size:${isVert ? 44 : 46}px;line-height:1.18;letter-spacing:-0.02em;font-weight:600;color:#0F172A;">
          The proof is scattered across 15 files. Chasing it costs more than he can afford.
        </h2>
      </div>
      <div id="pile">
        ${items
          .map(
            (it, idx) => `<div class="card" id="c-${idx}" style="left:${it.spot.x}px;top:${it.spot.y}px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                <span style="font-size:13px;font-weight:600;color:${it.tone};">${it.tag}</span>
                <span class="font-data" style="font-size:12px;color:#64748B;">#${String(idx + 1).padStart(2, "0")}</span>
              </div>
              <div class="font-data" style="font-size:${isVert ? 15 : 15}px;font-weight:500;color:#0F172A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.name}</div>
            </div>`
          )
          .join("")}
      </div>
    </div>
    <script>
      const items = ${JSON.stringify(items)};
      window.__setProgress = (p) => {
        for (let i = 0; i < items.length; i++) {
          const el = document.getElementById("c-" + i);
          const local = Math.max(0, Math.min(1, (p - items[i].delayRatio) / 0.28));
          const ease = 1 - Math.pow(1 - local, 3);
          const dy = (1 - ease) * -120;
          const rot = items[i].spot.rot * ease + (1 - ease) * (i % 2 === 0 ? -9 : 9);
          const sc = 0.94 + 0.06 * ease;
          el.style.opacity = String(Math.min(1, local * 2.5));
          el.style.transform = "translate3d(0," + dy.toFixed(2) + "px,0) rotate(" + rot.toFixed(2) + "deg) scale(" + sc.toFixed(4) + ")";
        }
      };
      window.__setProgress(0);
    </script>
  </body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForFunction(() => document.fonts.ready);

  for (let f = 0; f < frameCount; f += 1) {
    const p = f / (frameCount - 1);
    await page.evaluate((val) => {
      (window as unknown as { __setProgress: (n: number) => void }).__setProgress(val);
    }, p);
    await page.screenshot({ path: path.join(outDir, `frame_${String(f).padStart(4, "0")}.png`) });
  }
}

async function main(): Promise<void> {
  const fontCss = loadNextFontCss();
  const files = fs.readdirSync(DEMO_PACK_DIR).sort();
  if (files.length !== 15) {
    throw new Error(`Expected 15 files in demo-pack, found ${files.length}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(fs.existsSync(CHROME_PATH) ? { executablePath: CHROME_PATH } : {}),
  });
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  const page = await context.newPage();

  for (const mode of ["landscape", "vertical"] as const) {
    const isVert = mode === "vertical";
    const w = isVert ? 1080 : 1920;
    const h = isVert ? 1920 : 1080;
    const dir = path.join(OUT_DIR, mode);
    fs.mkdirSync(dir, { recursive: true });

    // Scene 1: Cold open plates
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(buildColdOpenHtml(fontCss, w, h, "line1"), { waitUntil: "load" });
    await page.waitForFunction(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, "scene1_cold_line1.png") });

    await page.setContent(buildColdOpenHtml(fontCss, w, h, "both"), { waitUntil: "load" });
    await page.waitForFunction(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, "scene1_cold_both.png") });

    // Scene 2: Mess sequence (96 frames @ 30fps)
    await renderMessFrames(page, fontCss, files, w, h, path.join(dir, "mess_frames"));

    // Scene 8: Why it works plates
    for (const c of [1, 2, 3]) {
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(buildWhyCardHtml(fontCss, w, h, c), { waitUntil: "load" });
      await page.waitForFunction(() => document.fonts.ready);
      await page.screenshot({ path: path.join(dir, `scene8_why_${c}.png`) });
    }

    // Scene 9: End card plate
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(buildEndCardHtml(fontCss, w, h), { waitUntil: "load" });
    await page.waitForFunction(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, "scene9_end.png") });
  }

  // Landscape floating callout cards (transparent PNGs rendered at exact size)
  const calloutsL: Array<[string, string, string, "authority" | "overdue" | "cleared"]> = [
    ["callout_3_product.png", "The product", "DueProof reads all of them.", "authority"],
    [
      "callout_4a_recoverable.png",
      "Total recoverable",
      `<span class="font-data">₹6,84,596.70</span> recoverable`,
      "authority",
    ],
    [
      "callout_4b_interest.png",
      "MSMED Act Section 16",
      `<span class="font-data text-[#BE123C]" style="color:#BE123C;">₹32,196.70</span> interest under MSMED Act Section 16, at 3x the RBI Bank Rate (<span class="font-data">18.75%</span>)`,
      "overdue",
    ],
    [
      "callout_5_trust.png",
      "Provenance",
      "Every rupee links to the exact line it came from.",
      "authority",
    ],
    ["callout_6a_leverage.png", "31 March deadline", "Here is the leverage.", "overdue"],
    [
      "callout_6b_cliff.png",
      "Section 37(2)(g) disallowance",
      "Pay after 31 March and the buyer loses its tax deduction for the year.",
      "overdue",
    ],
    [
      "callout_6c_tax.png",
      "Additional tax payable",
      `<span class="font-data" style="color:#BE123C;">₹1,39,149.18</span> more tax. Section 37(2)(g), Income-tax Act 2025.`,
      "overdue",
    ],
    [
      "callout_7_action.png",
      "Recovery actions",
      "A reminder, three notices and a filing-ready pack. One click each.",
      "authority",
    ],
  ];

  const overlayDir = path.join(OUT_DIR, "overlays");
  fs.mkdirSync(overlayDir, { recursive: true });
  for (const [name, eyebrow, body, accent] of calloutsL) {
    // Render landscape pill (860x180 transparent canvas -> tight content)
    await renderHtml(
      page,
      860,
      190,
      fontCss,
      `<div style="padding:4px;">${calloutPillHtml(eyebrow, body, accent, 820)}</div>`,
      path.join(overlayDir, name),
      true
    );
    // Render vertical full-width header card (980x240) on white surface
    const vHeaderHtml = `<div style="width:980px;height:240px;display:flex;align-items:center;">
      <div style="width:100%;padding:26px 32px;border-radius:12px;border:1px solid #CBD5E1;border-left:6px solid ${
        accent === "overdue" ? "#BE123C" : "#1E3A8A"
      };background:#FFFFFF;">
        <div style="display:inline-flex;padding:5px 12px;border-radius:5px;background:${
          accent === "overdue" ? "#FFF1F2" : "#EFF6FF"
        };font-size:17px;font-weight:600;color:${
      accent === "overdue" ? "#BE123C" : "#1E3A8A"
    };margin-bottom:12px;">${eyebrow}</div>
        <div style="font-size:34px;line-height:1.24;font-weight:600;letter-spacing:-0.015em;color:#0F172A;">${body}</div>
      </div>
    </div>`;
    await renderHtml(
      page,
      980,
      240,
      fontCss,
      vHeaderHtml,
      path.join(overlayDir, `v_${name}`),
      true
    );
  }

  await context.close();
  await browser.close();
  console.log("Rendered all title plates, mess frames, and overlays to", OUT_DIR);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
