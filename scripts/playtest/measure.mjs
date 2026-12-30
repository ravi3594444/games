/*
 * Fixed viewpoints: screenshots plus the overlay numbers on every preset.
 *   node scripts/playtest/measure.mjs [label] [--nonumbers]
 * Screenshots go to $SHOTS/<label>-<view>.png, numbers to $SHOTS/<label>.json.
 * Software rendering: draw calls and triangles are real, the milliseconds are NOT a real frame rate.
 */
import { writeFileSync } from 'node:fs';
import { open, ready, shot } from './harness.mjs';

const label = process.argv[2] || 'now';
const numbers = !process.argv.includes('--nonumbers');
const only = (process.env.VIEWS || '').split(',').filter(Boolean);
const SHOTS = process.env.SHOTS || '/tmp/shots';

export const VIEWS = {
  lake: { x: 2, z: 30, yaw: 0.04, pitch: 0.02, hour: 17.6 },
  cabin: { x: -13.5, z: -7.5, yaw: 0.14, pitch: 0.02, hour: 17.8 },
  night: { x: -13.5, z: -9.5, yaw: 0.14, pitch: 0.0, hour: 22.5 },
  near: { x: -24.0, z: 10.0, yaw: 0.8, pitch: -0.42, hour: 11 },
};

const { browser, page, errors } = await open();
await ready(page);
await page.keyboard.press('F3');
await page.evaluate(() => {
  const T = window.__tarn;
  // play mode without the menus and HUD: CSS animations on top of seconds-long software frames pile up
  // compositor memory until the tab is killed, and the pictures are about the 3D view anyway
  T.G.mode = 'play';
  T.G.S.flags.intro = true;
  document.getElementById('title').style.display = 'none';
});
const goto = (v) =>
  page.evaluate((v) => {
    const T = window.__tarn,
      p = T.player;
    p.x = v.x;
    p.z = v.z;
    p.yaw = v.yaw;
    p.pitch = v.pitch;
    p.y = T.groundAt(v.x, v.z);
    T.G.S.hour = v.hour;
    T.G.S.health = T.G.S.food = T.G.S.warmth = 100;
    for (let i = 0; i < 24; i++) T.tick(1 / 60);
    T.G.toastT = 0;
    document.getElementById('toast').innerHTML = '';
    T.enemies.forEach((e) => e.mesh && (e.mesh.visible = false));
  }, v);
const setMode = (m) =>
  page.evaluate((m) => {
    const T = window.__tarn;
    for (let i = 0; i < 5 && T.quality.mode !== m; i++) T.cycleQuality();
  }, m);
/* draws one frame and waits for the GPU, so the time covers the actual rendering */
const draw = (full) =>
  page.evaluate((full) => {
    const T = window.__tarn,
      gl = document.getElementById('view').getContext('webgl2'),
      t = performance.now();
    T.render(full);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const ms = performance.now() - t;
    return { calls: T.stats.calls, tris: T.stats.triangles, ms };
  }, full);

const result = {};
if (numbers)
  for (const [mode, name] of [[1, 'Fast'], [2, 'Balanced'], [3, 'Sharp']]) {
    await setMode(mode);
    for (const view of ['lake', 'cabin']) {
      await goto(VIEWS[view]);
      await draw(true);
      console.log('full done', name, view);
      const f = [];
      for (let i = 0; i < 4; i++) f.push(await draw(false));
      const avg = (k) => Math.round(f.reduce((a, b) => a + b[k], 0) / f.length);
      result[name + ' ' + view] = { calls: avg('calls'), tris: avg('tris'), swms: avg('ms') };
      console.log(name, view, JSON.stringify(result[name + ' ' + view]));
    }
  }
await setMode(2);
for (const [name, v] of Object.entries(VIEWS)) {
  if (only.length && !only.includes(name)) continue;
  await goto(v);
  const r = await draw(true);
  await page.evaluate((ms) => window.__tarn.statsFrame(ms / 1000 + 0.5, ms), r.ms);
  await shot(page, label + '-' + name);
}
writeFileSync(SHOTS + '/' + label + '.json', JSON.stringify(result, null, 1));
console.log('errors', JSON.stringify(errors.slice(0, 8)));
await browser.close();
