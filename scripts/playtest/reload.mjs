/* Builds, drops and equips things, reloads the page and checks they all come back. */
import { open, ready } from './harness.mjs';
const { browser, page, errors } = await open();
await ready(page);
const read = () => {
  const T = window.__tarn, S = T.G.S;
  return { placed: S.placed.map((p) => `${p.id}:${p.hp}`), pack: S.pack?.items, drop: S.drop, gear: S.gear, level: S.level, day: S.day, inv: S.inv.log };
};
const before = await page.evaluate(() => {
  const T = window.__tarn, S = T.G.S;
  T.startPlay();
  T.closeModal();
  for (const [i, id] of ['palisade', 'spikes', 'campfire', 'crate', 'post', 'fence', 'bench'].entries()) {
    const p = { id, x: -6 + i * 3, z: 40, ry: 0 };
    S.placed.push(p);
    T.place(p);
  }
  S.gear.melee = { id: 'spear', dur: 12 };
  S.gear.bow = { id: 'bow', dur: 40 };
  S.pack = { x: 4, z: 36, items: { log: 3 } };
  S.dropDay = S.day;
  S.hour = 11;
  S.inv.log = 9;
  for (let i = 0; i < 20; i++) T.tick(0.05);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); // leaving to the scenic view saves
  return true;
});
const a = await page.evaluate(read);
await page.reload();
await ready(page);
await page.evaluate(() => {
  const T = window.__tarn;
  T.startPlay();
  T.closeModal();
  for (let i = 0; i < 10; i++) T.tick(0.05);
});
const b = await page.evaluate(read);
console.log(before && JSON.stringify(a));
console.log(JSON.stringify(b));
console.log(JSON.stringify(a) === JSON.stringify(b) ? 'RELOAD OK' : 'RELOAD DIFFERS');
console.log(errors.filter((e) => !e.includes('GPU stall')).slice(0, 8));
await browser.close();
