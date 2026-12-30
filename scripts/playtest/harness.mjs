/*
 * Headless playtest harness. Needs two tools that are deliberately not app dependencies:
 *   npm i --no-save playwright-core @sparticuz/chromium
 * Then, with the app running:   node scripts/playtest/survival.mjs
 * BASE_URL (default http://127.0.0.1:3000) and CHROMIUM_PATH can override the defaults.
 *
 * "libnspr4.so: cannot open shared object file"? Outside AWS the bundled libraries are not unpacked.
 * Brotli-decompress and untar node_modules/@sparticuz/chromium/bin/al2023.tar.br into a folder and
 * run with LD_LIBRARY_PATH=<folder>/lib.
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const SHOTS = process.env.SHOTS || '/tmp/shots';
mkdirSync(SHOTS, { recursive: true });

async function executable() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const sparticuz = (await import('@sparticuz/chromium')).default;
  return sparticuz.executablePath();
}

export async function open(w=Number(process.env.VW)||800,h=Number(process.env.VH)||450) {
  const browser = await chromium.launch({ executablePath: await executable(), headless: true, args: ['--no-sandbox','--no-zygote','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage','--disable-gpu-watchdog'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.type()+': '+m.text().slice(0,400)));
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.stack));
  page.setDefaultTimeout(150000);
  await page.addInitScript(() => localStorage.setItem('tarnhollow.gfx', '1'));
  // headless Chromium has no sound device, and its stand-in grows memory without limit
  await page.addInitScript(() => (window.AudioContext = window.webkitAudioContext = undefined));
  // CSS animations over seconds-long software frames pile up compositor memory until the tab is killed
  await page.addInitScript(() =>
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;backdrop-filter:none!important}';
      document.head.appendChild(style);
    }),
  );
  await page.goto(BASE + '/?debug');
  return { browser, page, errors };
}

export async function ready(page) {
  await page.waitForFunction(() => window.__tarn || document.getElementById('err')?.style.display === 'block', null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => { window.__tarn.debug.paused = true; });
  console.log('err:', await page.evaluate(() => document.getElementById('err').textContent));
}
export async function frame(page, n = 1) {
  await page.evaluate((n) => { const T = window.__tarn; for (let i = 0; i < n; i++) T.tick(0.05); T.render(true); }, n);
}
export async function shot(page, name) {
  await page.screenshot({ path: SHOTS + '/' + name + '.png', timeout: 200000 });
  console.log('shot', name);
}
