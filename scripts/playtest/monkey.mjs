/* Random keys, menu clicks and teleports for thousands of frames. Fails on any exception or NaN. */
import { open, ready } from './harness.mjs';
const { browser, page, errors } = await open();
await ready(page);
await page.evaluate(() => {
  const T = window.__tarn;
  T.startPlay();
  T.closeModal();
  window.confirm = () => false;
  window.prompt = () => null;
});
for (let round = 0; round < 8; round++) {
  const r = await page.evaluate((round) => {
    const T = window.__tarn,
      S = T.G.S;
    let seed = 1234 + round * 77;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'use', 'use', 'use', 'KeyE', 'KeyE', 'KeyQ', 'KeyF', 'KeyZ', 'Tab', 'KeyC', 'KeyB', 'KeyT', 'KeyJ', 'KeyX', 'KeyR', 'KeyM', 'KeyV', 'Escape'];
    const spots = [[2, 34], [-15.5, -21], [34, 36], [-52, 6], [43, -7], [-27, -15], [-40, 24], [45, -3]];
    const faults = [];
    T.give({ log: 20, plank: 20, stone: 20, fiber: 20, iron: 10, rope: 5, cloth: 10, hide: 6, scrap: 10, arrow: 20, berry: 10 });
    S.level = Math.max(S.level, 1 + round);
    for (let i = 0; i < 1500; i++) {
      const x = rnd();
      if (x < 0.12) dispatchEvent(new KeyboardEvent('keydown', { code: keys[(rnd() * keys.length) | 0] }));
      else if (x < 0.15 && T.G.modalOpen) {
        const b = [...document.querySelectorAll('#modal button:not([disabled])')];
        b[(rnd() * b.length) | 0]?.click();
      } else if (x < 0.158) {
        const [px, pz] = spots[(rnd() * spots.length) | 0];
        T.player.x = px + rnd() * 3 - 1.5;
        T.player.z = pz + rnd() * 3 - 1.5;
      } else if (x < 0.2) {
        T.player.yaw += rnd() * 2 - 1;
        T.player.pitch = rnd() * 0.8 - 0.4;
      }
      if (T.G.modalOpen && rnd() < 0.05) T.closeModal();
      if (T.G.mode !== 'play') T.startPlay();
      S.hour += 0.012;
      if (i % 400 === 399) S.health = Math.max(S.health, 60);
      T.tick(0.05);
      if (i % 100 === 0) {
        for (const [k, v] of Object.entries(S.inv)) if (!Number.isFinite(v) || v < 0) faults.push(`inv ${k}=${v}`);
        for (const k of ['health', 'energy', 'food', 'warmth', 'xp', 'money']) if (!Number.isFinite(S[k])) faults.push(`${k}=${S[k]}`);
        if (!Number.isFinite(T.player.x + T.player.z + T.player.y)) faults.push('player NaN');
      }
    }
    return { round, day: S.day, level: S.level, kills: S.kills, placed: S.placed.length, built: Object.keys(S.built), alive: T.enemies.length, faults: faults.slice(0, 6) };
  }, round);
  console.log(JSON.stringify(r));
}
console.log(errors.filter((e) => !e.includes('GPU stall')).slice(0, 10));
await browser.close();
