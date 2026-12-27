/** The app, served by Vite and opened in headless Chrome, ready to be driven through window.capture. */
import { fileURLToPath } from 'node:url';
import puppeteer, { type Page } from 'puppeteer-core';
import { createServer } from 'vite';
import type { PresetName } from '../src/presets';
import '../src/capture';

export const FPS = 30;

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** The video is 540×960 CSS pixels, times `scale`. */
export async function openApp(scale: number): Promise<{ page: Page; close: () => Promise<void> }> {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error' });
  await server.listen();
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const close = async () => {
    await browser.close();
    await server.close();
  };

  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: scale });
  await page.goto(`${server.resolvedUrls!.local[0]}?capture`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.capture);
  return { page, close };
}

/** Start a run and advance it, without recording, to `from` seconds. */
export async function loadRun(page: Page, preset: PresetName, amount: number | undefined, from = 0): Promise<void> {
  // undefined would arrive in the page as null.
  await page.evaluate((preset, amount) => window.capture!.load(preset, amount ?? undefined), preset, amount ?? null);
  // Hidden mode resizes the view, which clears it, so let that happen before anything is drawn.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  // Frame by frame, because the camera moves a little on each one.
  await page.evaluate(
    (frames, seconds) => {
      for (let i = 0; i < frames; i++) window.capture!.step(seconds);
    },
    Math.round(from * FPS),
    1 / FPS,
  );
}
