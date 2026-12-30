# Testing

## Static
```bash
npx next typegen && npx tsc --noEmit && npm run build
```
These do not check the engine's JavaScript logic. Play it.

## Headless playtests
```bash
npm i --no-save playwright-core @sparticuz/chromium   # bundles its own Chromium libraries
npm run build && npm start &
node scripts/playtest/survival.mjs    # combat, horde, death, building, multi-day soak
node scripts/playtest/reload.mjs     # everything placed or dropped survives a reload
node scripts/playtest/monkey.mjs     # random keys, menu clicks and teleports
node scripts/playtest/base.mjs       # grid walls, gate, repair, rifle
node scripts/playtest/systems.mjs     # migration, hunting, loot, truck, sleep, cloud save
```
Screenshots land in `/tmp/shots` (`SHOTS=` to change). The first frame takes 2–3 minutes to compile
shaders in software; later frames about 8 s. Simulating without drawing is fast.

`systems.mjs` writes test players to the database. Clean up afterwards: `DELETE FROM saves;`
(only on a development database).

## The `?debug` hook
Opening `/?debug` exposes `window.__tarn` (`tick`, `render`, `spawn`, `give`, `G`, `player`, …) with the
frame loop paused (`__tarn.debug.paused = false` to run it). It is a cheat console and ships in
production; remove it in `boot.js` if the leaderboard ever matters.

## Manual checklist
- [ ] no black flashes or trembling while walking, turning, being hit
- [ ] first tree felled and first zombie cause no freeze
- [ ] night is dark but readable
- [ ] sounds are pleasant
- [ ] touch controls reach everything
