/* Grid walls, gate, stone wall, repair and the rifle. */
import { open, ready, shot } from './harness.mjs';
const { browser, page, errors } = await open(960, 540);
await ready(page);
const run = (fn) => page.evaluate(fn);
const log = (k, v) => console.log(k, JSON.stringify(v));
log('base', await run(() => {
  const T = window.__tarn, S = T.G.S;
  T.startPlay();
  T.closeModal();
  window.step = (n) => { for (let i = 0; i < n; i++) T.tick(0.05); };
  window.press = (c) => dispatchEvent(new KeyboardEvent('keydown', { code: c }));
  S.hour = 14;
  T.give({ log: 60, plank: 20, stone: 60, rope: 4, fiber: 20 });
  const place = (id, x, z, yaw, turns = 0) => {
    T.player.x = x; T.player.z = z; T.player.yaw = yaw; step(1);
    press('KeyB');
    document.querySelector(`[data-a="pl-${id}"]`).click();
    for (let i = 0; i < turns; i++) press('KeyR');
    step(2);
    press('use');
    step(2);
  };
  place('gate', 1.2, 37.5, 0);
  place('stonewall', 3.6, 37.5, 0);
  place('palisade', -1.2, 37.5, 0);
  place('palisade', 3.6, 37.5, -Math.PI / 2, 1);
  return S.placed.map((p) => [p.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(2)]);
}));
log('gate', await run(() => {
  const T = window.__tarn, S = T.G.S;
  const g = S.placed.find((p) => p.id === 'gate');
  const walk = () => { T.player.x = g.x; T.player.z = g.z + 1.4; T.player.yaw = 0; step(1); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); step(30); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); step(10); return +(T.player.z - g.z).toFixed(2); };
  const shut = walk();
  T.player.x = g.x; T.player.z = g.z + 1.4; step(1); press('KeyE'); step(1);
  const open = walk();
  return { throughShut: shut, throughOpen: open, saved: g.open };
}));
log('repair', await run(() => {
  const T = window.__tarn, S = T.G.S, w = S.placed.find((p) => p.id === 'stonewall');
  w.hp = 100;
  T.player.x = w.x; T.player.z = w.z + 1.2; step(5);
  const prompt = document.getElementById('prompt').textContent, stone = S.inv.stone;
  press('KeyE'); step(1);
  return { prompt, hp: w.hp, spent: stone - S.inv.stone };
}));
await run(() => { const T = window.__tarn; T.player.x = 6.5; T.player.z = 43.5; T.player.yaw = 0.55; T.player.pitch = -0.14; step(10); document.getElementById('toast').innerHTML = ''; T.tick(0.016); T.render(true); });
await shot(page, 'base');
log('rifle', await run(() => {
  const T = window.__tarn, S = T.G.S;
  S.gear.bow = { id: 'rifle', dur: 90 }; S.inv.bullet = 6; T.refreshTools(); T.setTool('bow');
  T.player.x = 2; T.player.z = 34; T.player.yaw = 0; step(2);
  const e = T.spawn('walker', 2, 28, { t: 99 }), far = T.spawn('walker', 20, 34, { t: 99 });
  e.stagger = 9; far.stagger = 9; step(1);
  T.player.pitch = Math.atan2(e.root.position.y + 1.1 - (T.player.y + 1.68), 6); step(2);
  press('use'); step(1);
  return { walker: e.hp, farAlerted: far.state, bullets: S.inv.bullet };
}));
await run(() => { const T = window.__tarn; T.enemies.splice(0).forEach((e) => (e.root.visible = false)); T.player.pitch = -0.05; step(30); T.player.z = 34; T.tick(0.016); T.render(true); });
await shot(page, 'held-rifle');
await run(() => { const T = window.__tarn; T.give({ bullet: 1, log: 1, iron: 2 }); T.survivalMenu('pack'); });
await shot(page, 'pack-rifle');
log('errors', errors.filter((e) => !e.includes('GPU stall')).slice(0, 8));
await browser.close();
