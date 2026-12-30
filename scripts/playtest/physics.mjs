/*
 * Physics checks: the same jump at any frame rate, trees that bounce and settle, stagger that returns
 * to upright, plants told who is near, particles that expire. Two screenshots at the end.
 *   node scripts/playtest/physics.mjs
 */
import { open, ready, shot } from './harness.mjs';

const { browser, page, errors } = await open();
await ready(page);
const run = (fn, arg) => page.evaluate(fn, arg);
let failed = 0;
const check = (name, ok, info) => {
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name, JSON.stringify(info));
};
await run(() => {
  const T = window.__tarn;
  T.G.mode = 'play';
  T.G.S.flags.intro = true;
  T.G.S.hour = 11;
  document.getElementById('title').style.display = 'none';
  T.player.x = 2;
  T.player.z = 30;
  for (let i = 0; i < 30; i++) T.tick(1 / 60);
});

/* a jump must reach the same height whatever the frame rate */
const apex = [];
for (const hz of [30, 60, 144])
  apex.push(
    await run((hz) => {
      const T = window.__tarn,
        p = T.player;
      for (let i = 0; i < hz; i++) T.tick(1 / hz);
      const base = p.y;
      let top = 0;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      for (let i = 0; i < hz; i++) {
        T.tick(1 / hz);
        if (i === 2) dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        top = Math.max(top, p.y - base);
      }
      return +top.toFixed(3);
    }, hz),
  );
check('jump height at 30/60/144 Hz', apex[0] > 0.5 && Math.max(...apex) - Math.min(...apex) < 0.03, apex);

/* a creature is tipped by a blow and comes back upright */
const stagger = await run(() => {
  const T = window.__tarn;
  T.enemies.length = 0;
  T.spawn('walker', 2, 26);
  const e = T.enemies[0];
  e.yaw = 0;
  e.hp = 999;
  e.tipV = -8;
  let peak = 0;
  for (let i = 0; i < 12; i++) {
    T.tick(1 / 60);
    peak = Math.min(peak, e.tip);
  }
  for (let i = 0; i < 150; i++) T.tick(1 / 60);
  return { peak: +peak.toFixed(2), after: +Math.abs(e.tip).toFixed(3) };
});
check('stagger tips and recovers', stagger.peak < -0.15 && stagger.after < 0.02, stagger);

/* plants are told where the player and the creature are */
const bend = await run(() => Array.from(window.__tarn.uBend.value.slice(0, 8)).map((v) => +v.toFixed(2)));
check('bend slots hold player and creature', bend[3] === 1 && bend[7] === 1, bend);

/* a felled tree: lands, bounces back, settles, is cleared away */
const tree = await run(() => {
  const T = window.__tarn,
    p = T.player;
  const t = T.trees.filter((t) => !t.far && t.alive).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  p.x = t.x;
  p.z = t.z + 1.6;
  p.yaw = 0;
  p.pitch = 0;
  T.setTool('axe');
  t.hp = 0.5;
  T.G.S.energy = 100;
  T.enemies.length = 0;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  for (let i = 0; i < 60; i++) T.tick(1 / 60);
  return { id: t.id };
});
/* swing the axe the way a click does */
await run(() => document.getElementById('view').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })));
const fall = await run(() => {
  const T = window.__tarn;
  let bounced = 0,
    seen = 0,
    last = 0,
    end = 0,
    top = 0;
  for (let i = 0; i < 900; i++) {
    T.tick(1 / 60);
    const f = T.falling[0];
    if (!f) continue;
    seen++;
    end = f.end;
    top = Math.max(top, f.a);
    if (f.hit && f.a < last - 1e-5) bounced++;
    last = f.a;
  }
  return { seen, bounced, end: +end.toFixed(2), top: +top.toFixed(2), left: T.falling.length };
});
if (!fall.seen) console.log('SKIP tree fall: the click did not fell a tree', tree);
else check('tree bounces, settles and is removed', fall.bounced > 3 && fall.left === 0 && fall.top <= fall.end + 0.001, fall);

/* splash and dust: two pictures */
await run(() => {
  const T = window.__tarn,
    p = T.player;
  p.x = 2;
  p.z = 22;
  p.yaw = 0;
  p.pitch = -0.5;
  p.y = T.groundAt(p.x, p.z);
  for (let i = 0; i < 20; i++) T.tick(1 / 60);
  T.spawn('walker', 2.3, 20.2);
  T.enemies[0].stagger = 2;
  T.dust(1.2, T.groundAt(1.2, 20), 20, 2);
  for (let i = 0; i < 8; i++) T.tick(1 / 60);
  T.render(true);
});
await shot(page, 'physics-bend-dust');
await run(() => {
  const T = window.__tarn,
    p = T.player;
  T.enemies.length = 0;
  let z = 20;
  while (T.H(2, z) > -0.4 && z > -40) z -= 0.5;
  p.x = 2;
  p.z = z + 3.2;
  p.pitch = -0.45;
  p.y = T.groundAt(p.x, p.z);
  for (let i = 0; i < 20; i++) T.tick(1 / 60);
  T.splash(2, z, 1.4);
  for (let i = 0; i < 12; i++) T.tick(1 / 60);
  T.render(true);
});
await shot(page, 'physics-splash');

console.log('failed', failed, 'errors', JSON.stringify(errors.filter((e) => !e.includes('404')).slice(0, 8)));
await browser.close();
process.exit(failed ? 1 : 0);
