import { chromium, type Locator, type Page } from "playwright";
import fs from "node:fs";
import path from "node:path";

const APP_URL = process.env.DUEPROOF_URL ?? "http://localhost:3099";
const OUT_RAW_DIR = path.resolve("video/out/raw");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

interface CaptureEvents {
  videoFpsHint: number;
  width: number;
  height: number;
  events: Record<string, number>;
  boxes: Record<string, { x: number; y: number; width: number; height: number }>;
}

const CURSOR_INIT_SCRIPT = `
(() => {
  if (window.__dpCursorInstalled) return;
  window.__dpCursorInstalled = true;
  const install = () => {
    if (document.getElementById("dp-demo-cursor")) return;
    const el = document.createElement("div");
    el.id = "dp-demo-cursor";
    el.style.cssText = [
      "position:fixed",
      "left:0px",
      "top:0px",
      "width:26px",
      "height:26px",
      "pointer-events:none",
      "z-index:2147483647",
      "transform:translate(-2px,-2px)",
      "transition:opacity 180ms ease",
      "opacity:0"
    ].join(";");
    el.innerHTML = \`<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 2L3 20.5L8.2 15.8L12.1 23L15.1 21.5L11.2 14.3L18.2 14.3L3 2Z" fill="#0F172A" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
    </svg>\`;
    document.documentElement.appendChild(el);
    window.addEventListener("mousemove", (e) => {
      el.style.opacity = "1";
      el.style.left = e.clientX + "px";
      el.style.top = e.clientY + "px";
    }, { passive: true });
    window.addEventListener("mousedown", () => {
      el.style.transform = "translate(-2px,-2px) scale(0.88)";
    }, { passive: true });
    window.addEventListener("mouseup", () => {
      el.style.transform = "translate(-2px,-2px) scale(1)";
    }, { passive: true });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install, { once: true });
  } else {
    install();
  }
})();
`;

async function smoothMove(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  durationMs: number
): Promise<{ x: number; y: number }> {
  const steps = Math.max(16, Math.round(durationMs / 16));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    // Cubic ease-in-out
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const x = from.x + (to.x - from.x) * eased;
    const y = from.y + (to.y - from.y) * eased;
    await page.mouse.move(x, y);
    await page.waitForTimeout(Math.round(durationMs / steps));
  }
  return to;
}

async function moveAndClick(
  page: Page,
  cursor: { x: number; y: number },
  locator: Locator,
  moveMs = 550
): Promise<{ x: number; y: number }> {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Target locator has no boundingBox");
  }
  const target = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await smoothMove(page, cursor, target, moveMs);
  await page.waitForTimeout(600);
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
  return target;
}

async function recordBox(
  boxes: Record<string, { x: number; y: number; width: number; height: number }>,
  key: string,
  locator: Locator
): Promise<void> {
  const b = await locator.boundingBox();
  if (b) {
    boxes[key] = {
      x: Math.round(b.x),
      y: Math.round(b.y),
      width: Math.round(b.width),
      height: Math.round(b.height),
    };
  }
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_RAW_DIR, { recursive: true });
  for (const f of fs.readdirSync(OUT_RAW_DIR)) {
    if (f.endsWith(".webm")) {
      fs.unlinkSync(path.join(OUT_RAW_DIR, f));
    }
  }

  const launchOpts = {
    headless: true,
    ...(fs.existsSync(CHROME_PATH) ? { executablePath: CHROME_PATH } : {}),
  };

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    recordVideo: {
      dir: OUT_RAW_DIR,
      size: { width: 1920, height: 1080 },
    },
    reducedMotion: "no-preference",
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  const page = await context.newPage();
  const t0 = Date.now();
  const mark = (name: string) => {
    const ms = Date.now() - t0;
    events[name] = ms;
    console.log(`[mark] ${name}: ${(ms / 1000).toFixed(2)}s`);
  };

  const events: Record<string, number> = {};
  const boxes: Record<string, { x: number; y: number; width: number; height: number }> = {};

  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.fonts.ready);
  await page.getByRole("button", { name: /Load demo case/i }).first().waitFor({ state: "visible" });
  // Let hero settle animation complete cleanly
  await page.waitForTimeout(1050);
  mark("heroReady");

  let cursor = { x: 260, y: 380 };
  await page.mouse.move(cursor.x, cursor.y);
  await page.waitForTimeout(300);

  const loadBtn = page.getByRole("button", { name: /Load demo case/i }).first();
  await recordBox(boxes, "loadDemoBtn", loadBtn);
  cursor = await moveAndClick(page, cursor, loadBtn, 550);
  mark("clickedLoadDemo");

  // Wait for processing read progress and record mid-processing moment
  await page.getByText(/of 15 read/i).waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(900);
  mark("processingMid");

  // Wait for loaded workbench (Recovery plan opens first)
  await page.getByText("Total recoverable").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(1900);
  mark("workbenchLoaded");

  await recordBox(boxes, "summaryStrip", page.getByRole("button", { name: /Total recoverable/i }).locator(".."));
  const recoverableBtn = page.getByRole("button", { name: /Total recoverable/i });
  const interestBtn = page.getByRole("button", { name: /Section 16 interest/i });
  await recordBox(boxes, "recoverableBtn", recoverableBtn);
  await recordBox(boxes, "interestBtn", interestBtn);

  // Hold cleanly on Summary strip for WHAT HE IS OWED zooms
  await page.waitForTimeout(5500);
  mark("summaryHoldEnd");

  // Beat: TRUST -> click interest figure on summary strip, then drill into INV-104 for rich quoted lines
  cursor = await moveAndClick(page, cursor, interestBtn, 550);
  mark("openedSummaryInterest");
  const drawer = page.getByRole("dialog");
  await drawer.waitFor({ state: "visible" });
  await recordBox(boxes, "provenanceDrawer", drawer);
  await page.waitForTimeout(1800);

  const inv104Btn = drawer.getByRole("button", { name: "SGP/26-27/104" });
  cursor = await moveAndClick(page, cursor, inv104Btn, 500);
  mark("openedInvoice104");
  await page.waitForTimeout(5500);

  // Close drawer
  const closeDrawerBtn = drawer.getByRole("button", { name: /Close/i });
  cursor = await moveAndClick(page, cursor, closeDrawerBtn, 500);
  await drawer.waitFor({ state: "hidden" });
  mark("closedDrawer");
  await page.waitForTimeout(450);

  // Beat: THE MOMENT -> drag #payby back to day 0 (today), hold, then drag smoothly past 31 Mar 2027
  const paybySection = page.locator('section[aria-labelledby="payby-heading"]');
  await paybySection.scrollIntoViewIfNeeded();
  await recordBox(boxes, "paybySection", paybySection);
  await recordBox(boxes, "stepsSection", page.locator('section[aria-labelledby="steps-heading"]'));

  const slider = page.locator("#payby");
  const sBox = await slider.boundingBox();
  if (!sBox) throw new Error("#payby missing");
  await recordBox(boxes, "paybySlider", slider);

  const rangeInfo = await slider.evaluate((el: HTMLInputElement) => ({
    min: Number(el.min),
    max: Number(el.max),
    value: Number(el.value),
  }));

  const xForVal = (val: number) => {
    const pad = 8;
    const ratio = (val - rangeInfo.min) / Math.max(1, rangeInfo.max - rangeInfo.min);
    return sBox.x + pad + ratio * (sBox.width - pad * 2);
  };
  const cy = sBox.y + sBox.height / 2;

  // Move to current slider position, pause 600ms, drag back to day 0 (10 Dec 2026)
  const startThumb = { x: xForVal(rangeInfo.value), y: cy };
  await smoothMove(page, cursor, startThumb, 450);
  await page.waitForTimeout(600);
  await page.mouse.down();
  await smoothMove(page, startThumb, { x: xForVal(0), y: cy }, 400);
  await page.mouse.up();
  cursor = { x: xForVal(0), y: cy };
  await page.waitForTimeout(950);
  mark("sliderAtToday");

  // Slowly drag from day 0 past 31 Mar 2027 -> lands in early April showing ₹1,39,149.18
  const targetVal = Math.min(rangeInfo.max, Math.round(rangeInfo.max * 0.87));
  await page.waitForTimeout(600);
  await page.mouse.down();
  const dragSteps = 72;
  let cliffMarked = false;
  for (let i = 1; i <= dragSteps; i += 1) {
    const t = i / dragSteps;
    const x = xForVal(0) + (xForVal(targetVal) - xForVal(0)) * t;
    await page.mouse.move(x, cy);
    await page.waitForTimeout(48);
    if (!cliffMarked) {
      const taxVisible = await paybySection.getByText("₹1,39,149.18").isVisible().catch(() => false);
      if (taxVisible) {
        mark("sliderCrossedCliff");
        cliffMarked = true;
      }
    }
  }
  await page.mouse.up();
  cursor = { x: xForVal(targetVal), y: cy };
  if (!cliffMarked) mark("sliderCrossedCliff");
  await page.waitForTimeout(6200);
  mark("momentHoldEnd");

  // Beat: ACTION -> Copy WhatsApp message -> Open letter 1 -> Export recovery pack
  const waBtn = page.getByRole("button", { name: "Copy WhatsApp message" });
  await recordBox(boxes, "waBtn", waBtn);
  cursor = await moveAndClick(page, cursor, waBtn, 500);
  await page.getByRole("button", { name: "Copied" }).waitFor({ state: "visible" });
  mark("clickedWhatsApp");
  await page.waitForTimeout(2800);

  const letterBtn = page.getByRole("button", { name: "Open letter 1" });
  await recordBox(boxes, "letterBtn", letterBtn);
  cursor = await moveAndClick(page, cursor, letterBtn, 500);
  await page.getByText(/Reconcile and tax note/i).waitFor({ state: "visible" });
  mark("clickedOpenLetter1");
  await page.waitForTimeout(3200);

  const exportBtn = page.getByRole("button", { name: "Export recovery pack" });
  await recordBox(boxes, "exportBtn", exportBtn);
  cursor = await moveAndClick(page, cursor, exportBtn, 550);
  const exportDialog = page.getByRole("dialog");
  await exportDialog.waitFor({ state: "visible" });
  await recordBox(boxes, "exportDialog", exportDialog);
  mark("clickedExportPack");
  await page.waitForTimeout(4200);

  const rawVideo = await page.video()?.path();
  await context.close();
  await browser.close();

  if (!rawVideo || !fs.existsSync(rawVideo)) {
    throw new Error("Playwright did not save recorded video");
  }
  const destWebm = path.join(OUT_RAW_DIR, "capture.webm");
  if (fs.existsSync(destWebm)) fs.unlinkSync(destWebm);
  fs.renameSync(rawVideo, destWebm);

  const manifest: CaptureEvents = {
    videoFpsHint: 25,
    width: 1920,
    height: 1080,
    events,
    boxes,
  };
  fs.writeFileSync(
    path.join(OUT_RAW_DIR, "capture-events.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  console.log("Saved", destWebm, "and capture-events.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
