# Tarn Hollow — handoff

Read this first. It is the state of the project, how to work on it, and what to do next.

## What this is

A first-person survival game in the spirit of *Last Day on Earth: Survival*, in a procedurally built
mountain valley. Next.js (App Router) + three.js + PostgreSQL through Drizzle.

It started as `github.com/ravi3594444/games` ("Tarn Hollow", Vite + React, peaceful woodcutting).
This pass ported it to Next.js, added the survival-combat layer, fixed graphics stability problems
and added cloud saves. Nothing has been pushed back to that GitHub repo.

The owner's brief, in his words: tools and graphics not yet at the level of Last Day on Earth, the
graphics sometimes "shutter", use the small Rust Blender-like tool for 3D, research how to make good
3D games with AI, document everything, and leave a good handoff.

## Run it

```bash
npx drizzle-kit push          # creates the `saves` table (DATABASE_URL comes from .env)
npm run build && npm start    # or: npm run dev
node assets/sculta/build.mjs  # only if you edit the 3D models
```

Validation before finishing any change: `npx next typegen`, `npx tsc --noEmit`, `npm run build`.

## Map of the docs

| File | What is in it |
|---|---|
| `docs/ARCHITECTURE.md` | folders, data flow, rules that keep it fast |
| `docs/WORKLOG.md` | what was done in this pass and why, including bugs found by testing |
| `docs/STABILITY.md` | the "shutter": causes found, fixes, what to check next |
| `docs/SCULTA.md` | the 3D model pipeline |
| `docs/RESEARCH.md` | what was found on GitHub and the web, and what was taken from it |
| `docs/TESTING.md` | headless playtesting, the `?debug` hook |
| `docs/GAME_DESIGN.md` | rules and balance numbers |
| `docs/ORIGINAL_DESIGN.md` | the design doc of the original repo (story still applies; "no zombies" no longer does) |
| `docs/screenshots/` | a curated set of software-rendered captures (the tofu box beside "Day" is a missing emoji font in the test browser) |

## Verified, and not verified

**Verified** in headless Chromium (software WebGL) with scripted play, zero page errors: boot, crafting,
melee, bow, tree felling, daily tasks, horde arrival and door break-in, walls being attacked and
destroyed, death + pack recovery, camps, supply drop, deer hunting, Rosa's truck and debt payment,
sleeping, old-save migration, cloud save, leaderboard, a nine-day soak with four hordes, grid walls, the gate,
repair, the rifle, reload persistence, phone layouts (emulated) and a random-input test.

**Not verified** — nobody has seen these yet, so do not assume:
- frame rate on a real GPU (software rendering takes seconds per frame here),
- whether the owner's shudder is gone on *his* machine (the causes in `docs/STABILITY.md` are from
  reading the code; a moving picture cannot be checked headlessly),
- how anything sounds,
- mouse-look feel, real touch devices,
- balance over a long human play session.

First thing to do: ask the owner to play ten minutes and say where it stutters, with `G` on "Fast"
and then "Balanced".

## Next steps, in order of value

1. **Real-hardware performance pass.** 18 creatures plus forest. If slow: instance zombie limbs, or lower `MAX_ALIVE` on the Fast preset.
2. **Creature quality.** Sculta primitives read well at night but are simple up close. Options: richer Sculta scripts (`loft`, `smooth_add`, `subsurf`), or skinned glTF characters with real animation clips.
3. **Base building.** Walls, gate and two tiers snap to a grid. LDoE also has floors, roofs, windows, in-place upgrades and workstations (furnace, sewing table).
4. **Map travel.** LDoE's world map with separate zones (forest, quarry, bunker). One valley today.
5. **More depth:** furnace, more firearms, a dog, clothing slots, raid events, a reload animation and recoil for the rifle.
6. **Anti-cheat,** if the leaderboard matters: scores are reported by the client.
7. **Accounts,** if wanted: a save code (a random id) is the only credential now.

## Traps

- Do not add a `PointLight` at runtime; it recompiles every shader and freezes the game. Use `addEmitter` (`render/lights.js`).
- Do not create geometry in the frame loop.
- Never resize the renderer after drawing in a frame (see `docs/STABILITY.md`).
- Engine modules touch `window` when imported: only import them from the client, inside an effect.
- `G.S` is null until `restore()` runs in `boot.js`. Anything that reads the save must come after it.
- Geometry cloned from `assets` is shared. Do not dispose it (`userData.shared`).
- The engine is plain JavaScript (typed only at `boot.d.ts`), so TypeScript will not catch mistakes in it. Run the playtests.
