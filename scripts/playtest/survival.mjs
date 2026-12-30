import { open, ready, shot } from './harness.mjs';
const { browser, page, errors } = await open();
await ready(page);
const run = (fn, arg) => page.evaluate(fn, arg);
const draw = () => run(() => { const T = window.__tarn; T.tick(0.016); T.render(true); });
const log = (k, v) => console.log(k, JSON.stringify(v));

await draw(); await shot(page, 'title');
await run(() => { const T = window.__tarn; T.startPlay(); T.closeModal();
  window.step = (n, dt = 0.05) => { for (let i = 0; i < n; i++) T.tick(dt); };
});
await run(() => step(20)); await draw(); await shot(page, 'play');
await run(() => { const T = window.__tarn; T.give({log:12,stone:9,iron:4,fiber:14,cloth:3,scrap:6,hide:2,arrow:12,mushroom:3}); T.survivalMenu('pack'); });
await shot(page, 'pack');
await run(() => window.__tarn.survivalMenu('craft')); await shot(page, 'craft');

// craft a spear and fight
log('spear', await run(() => { const T = window.__tarn; document.querySelector('[data-a="mk-spear"]').click(); T.closeModal(); T.setTool('melee'); T.G.S.day = 2; T.G.S.hour = 22; return T.G.S.gear.melee; }));
await run(() => { const T = window.__tarn, p = T.player; p.x = 2; p.z = 30; p.yaw = 0; p.pitch = -0.08; T.enemies.length = 0;
  T.spawn('walker', 1.6, 27.3); T.spawn('brute', 4.2, 25.5); T.spawn('runner', -1, 25); T.spawn('wolf', 0, 26.5);
  for (const e of T.enemies) { e.yaw = 0; e.state = 'wander'; e.tx = e.x; e.tz = e.z; e.t = 99; e.stagger = 0.2; }
  step(2); });
await draw(); await shot(page, 'enemies');
log('after3s', await run(() => { const T = window.__tarn; step(60); return { hp: T.G.S.health, e: T.enemies.map(e => [e.type, e.state, +Math.hypot(e.x - T.player.x, e.z - T.player.z).toFixed(1)]) }; }));
await draw(); await shot(page, 'attack');
log('melee', await run(() => { const T = window.__tarn, S = T.G.S; let kills0 = S.kills;
  for (let i = 0; i < 400 && T.enemies.some(e => e.state !== 'dead'); i++) {
    const a = T.enemies.filter(e => e.state !== 'dead').sort((a,b) => Math.hypot(a.x-T.player.x,a.z-T.player.z) - Math.hypot(b.x-T.player.x,b.z-T.player.z))[0];
    T.player.yaw = Math.atan2(-(a.x - T.player.x), -(a.z - T.player.z));
    S.health = 100; S.energy = 100; if (!S.gear.melee) S.gear.melee = { id: 'spear', dur: 70 };
    dispatchEvent(new KeyboardEvent('keydown', { code: 'use' })); step(4);
  }
  return { kills: S.kills - kills0, level: S.level, xp: S.xp, inv: { cloth: S.inv.cloth, hide: S.inv.hide, meat: S.inv.meat, scrap: S.inv.scrap }, spear: S.gear.melee }; }));
// bow: aim at the chest of a walker on whatever ground it stands on
log('bow', await run(() => { const T = window.__tarn, S = T.G.S; T.enemies.forEach(e => e.hp = 0); S.gear.bow = { id: 'bow', dur: 120 }; T.refreshTools(); T.setTool('bow'); S.inv.arrow = 10;
  T.player.x = 2; T.player.z = 34; T.player.yaw = 0; step(2); const e = T.spawn('walker', 2, 27); const hp = e.hp;
  e.stagger = 5; step(1); const dy = (e.root.position.y + 1.2) - (T.player.y + 1.68); T.player.pitch = Math.atan2(dy, 7); step(30, 0.03);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'use' })); step(16, 0.03); return { before: hp, after: e.hp, arrows: S.inv.arrow, dy }; }));
await draw(); await shot(page, 'bow');
// tree felling
log('tree', await run(() => { const T = window.__tarn, S = T.G.S; T.setTool('axe'); const l = S.inv.log; T.enemies.forEach(e => e.hp = 0);
  let n = 0; for (let a = 0; a < 60 && n === 0; a++) { T.player.x = -40 + (a % 10) * 3; T.player.z = 34 + Math.floor(a / 10) * 3;
    for (let y = 0; y < 6.3; y += 0.3) { T.player.yaw = y; S.energy = 100; const before = Object.keys(S.felled).length;
      for (let k = 0; k < 8; k++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'use' })); step(12); if (Object.keys(S.felled).length > before) break; }
      if (Object.keys(S.felled).length > before) { n = 1; break; } } }
  return { felled: n, logs: S.inv.log - l, axe: S.gear.axe, tasks: S.tasks }; }));
// horde against the closed cabin
log('horde', await run(() => { const T = window.__tarn, S = T.G.S; S.day = 3; S.hordeDay = 3; S.hour = 21; T.G.doorOpen = false;
  const p = T.player; p.x = -15.5; p.z = -21; p.y = 2; const seen = []; 
  for (let i = 0; i < 900; i++) { step(1); S.health = 100; if (i % 150 === 0) seen.push({ alive: T.enemies.filter(e => e.state !== 'dead').length, door: T.G.doorOpen, near: T.enemies.filter(e => Math.hypot(e.x-p.x, e.z-p.z) < 7).length }); }
  return { seen, indoor: p.indoor, hordeNo: S.hordeNo, next: S.hordeDay }; }));
await run(() => { const T = window.__tarn, S = T.G.S; T.enemies.forEach(e => e.hp = 0); T.player.x = -10; T.player.z = -8; T.player.yaw = 0.6; T.player.pitch = -0.1; });
await run(() => step(10)); await draw(); await shot(page, 'horde');
// death and recovery, building
log('death', await run(() => { const T = window.__tarn, S = T.G.S; T.player.x = 2; T.player.z = 30; S.inv.log = 20; S.health = 0; step(2); const pack = S.pack; if (!pack) return { nopack: true, hp: S.health, modal: T.G.modalOpen, inv: S.inv.log }; T.player.x = pack.x; T.player.z = pack.z; step(8);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); step(2); return { had: pack.items, packNow: S.pack, logs: S.inv.log }; }));
log('build', await run(() => { const T = window.__tarn, S = T.G.S; T.enemies.forEach(e => e.hp = 0); T.player.x = 2; T.player.z = 30; T.player.yaw = 0; S.inv.log = 30; S.inv.fiber = 10; S.inv.stone = 10;
  for (const [id, yaw] of [['palisade', 0], ['spikes', 1.2], ['palisade', -1.2]]) { T.player.yaw = yaw; step(1); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' })); document.querySelector('[data-a="pl-' + id + '"]').click(); step(2); dispatchEvent(new KeyboardEvent('keydown', { code: 'use' })); step(2); }
  T.player.yaw = 0; const w = T.spawn('brute', 2, 23.5, { horde: true, state: 'chase' }); for (let i = 0; i < 300; i++) { step(1); S.health = 100; }
  return { placed: S.placed.map(p => [p.id, Math.round(p.hp)]), brute: w.hp }; }));
await run(() => { const T = window.__tarn; T.player.z = 31; T.player.pitch = -0.2; T.G.S.hour = 18; step(5); }); await draw(); await shot(page, 'build');
// supply drop and long soak across several days
log('soak', await run(() => { const T = window.__tarn, S = T.G.S; let deaths = 0, maxAlive = 0, drops = 0;
  for (let i = 0; i < 9000; i++) { step(1, 0.05); if (i % 3 === 0) S.hour += 0.02; if (S.health < 30) S.health = 100; S.food = 80; S.warmth = 100; T.closeModal && T.G.modalOpen && T.closeModal(); maxAlive = Math.max(maxAlive, T.enemies.length); }
  return { day: S.day, hordeNo: S.hordeNo, maxAlive, dropDay: S.dropDay, enemies: T.enemies.length, saveBytes: JSON.stringify(S).length }; }));
await run(() => { const T = window.__tarn; T.G.S.hour = 13; T.player.x = 2; T.player.z = 30; T.player.yaw = 0; T.player.pitch = 0.05; step(10); }); await draw(); await shot(page, 'day');
log('errors', errors.filter(e => !e.includes('GPU stall')).slice(0, 12));
await browser.close();
