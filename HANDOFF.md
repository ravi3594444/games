# Tarn Hollow — handoff

Read this first. It is the state of the project, how to work on it, and what to do next.
Updated 30 Dec 2026 after the graphics and physics pass. The previous agent finished the code
but did not update this file; the state below was verified from the files in the zip, not from
the old handoff text.

## What this is

A first-person survival game in the spirit of *Last Day on Earth: Survival*, in a procedurally built
mountain valley. Next.js (App Router) + three.js + PostgreSQL through Drizzle.
Repo: github.com/ravi3594444/games, branch main. Last pushed commit before this pass:
5176cfbfec47cb603bdaaa0e5c961561d2bebc18 ("Enhance Rust 3D games").
This zip (enhance-graphics-and-physics) is the next pass and still needs pushing.

Owner brief for this pass, from six reference reels he supplied 30 Dec 2026:
optimization, realism, wind, good lighting, textures, the NVIDIA Frame Warp idea, and physics.
Reference techniques: frustum culling + LOD (Begone), multi-layer noise grass wind (Grassworks 2.0),
one wind dial for the whole world (Vanya, Rust + Bevy), edge decals for cheap detail (Gilad),
fog separation + dynamic lantern light + contact shading (snow reel checklist),
Frame Warp camera slide for latency feel (Ethermoor).

## Run it

```bash
npx drizzle-kit push          # creates the `saves` table (DATABASE_URL comes from .env)
npm run build && npm start    # or: npm run dev
node assets/sculta/build.mjs  # only if you edit the 3D models
```

Validation before finishing any change: `npx next typegen`, `npx tsc --noEmit`, `npm run build`,
then the headless playtests in `scripts/playtest/`.

## What this pass added (verified in files, 30 Dec 2026)

- **One wind for the whole valley** — `src/game/world/wind.js` (126 lines).
  Grass, flowers, reeds, bushes, trees, mist, smoke, spray, flames, fireflies and wind sound
  all read one wind state (direction, strength about 0.3 still to 1.8 gusting, integrated phase
  so speed changes never make waves jump). `uWindDetail = 0` on Fast (one wave only).
  Bodies pushing through plants: up to 8 pushers per frame (`clearPushers` / `addPusher`),
  so the player and creatures bend vegetation aside. Fog drift shares one Float32Array
  across every fogged shader.
- **Edge wear without extra triangles** — `src/game/render/wear.js` (52 lines).
  Shader knows each pixel's distance from a box edge (Builder boxes carry local position and
  half size; rocks carry baked sharpness) and lightens worn edges, with a metal option for
  bare steel showing through. Off on Fast. This is the edge-decal idea done in shader.
- **Performance overlay** — `src/game/systems/perf.js` (76 lines).
  F3 toggles FPS, frame time, CPU time, draw calls and triangles; `?stats` starts with it on.
  Renderer counters reset once per frame in `render/post.js`, so every pass is included.
  Presets: Fast, Balanced, Sharp.
- **Physics folder** — `src/game/physics/` (8 files, about 690 lines):
  arrows, collision, creatures, debris, particles, player, step, treefall.
  Arrow flight, creature knockback/stagger, debris, particle bursts, player movement physics,
  fixed-step update, and tree falling are separate modules now.
- **Contact shading** — `src/game/world/contact.js` + `contactBake.js` (125 lines).
  Objects get ground contact darkening so they sit in the world instead of floating.
- **Puffs** — `src/game/world/puffs.js` (44 lines). Soft particle puffs for impacts/movement.
- Wind, fog, materials, post, textures, forest, meadow, structures, terrain, vegetation
  geometry, water, waterfall and wildlife were all touched to read the shared wind state.

## Not done / not verified — do not assume

- **Frame Warp is NOT in this zip.** No warp/reprojection code found by search.
  The NVIDIA camera-slide latency trick is still to do, and it goes last, after real
  optimization is measured. First-person version: render slightly wider, shift final image
  by mouse delta since frame start.
- **Nothing in this pass has been run yet by the owner.** Code present is not proof.
  Frame rate on a real GPU, wind look, physics feel, mouse-look feel, sound, real touch
  devices, and long-session balance are all unverified.
- Docs `docs/WORKLOG.md` and this file were stale in the zip; WORKLOG still needs a
  graphics/physics entry with before/after numbers.
- Old verified list (previous pass, headless Chromium, zero page errors): boot, crafting,
  melee, bow, tree felling, daily tasks, horde arrival and door break-in, walls attacked
  and destroyed, death + pack recovery, camps, supply drop, deer hunting, Rosa's truck
  and debt payment, sleeping, old-save migration, cloud save, leaderboard, nine-day soak
  with four hordes, grid walls, gate, repair, rifle, reload persistence, phone layouts,
  random-input test. Re-run playtests after this pass before claiming any of it still holds.

## Next steps, in order

1. Push this zip to games main as one commit, no conflict, verify head.
2. Owner plays ten minutes: Fast first, then Balanced, F3 overlay on, report where it
   stutters with the numbers shown.
3. Culling/LOD bands measured against frame budget (near full, mid simple, far billboard/hidden;
   grass radius around player; far creatures update less often). Proof: frame-time numbers.
4. Frame Warp camera slide, only if weak-PC feel still needs it after step 3.
5. Creature quality, base building depth (floors, roofs, windows, workstations), map travel
   zones, furnace/dog/clothing/raid events, anti-cheat, accounts — as before, in that order.

## Traps

- Do not add a `PointLight` at runtime; it recompiles every shader and freezes the game.
  Use `addEmitter` (`render/lights.js`).
- Do not create geometry in the frame loop.
- Never resize the renderer after drawing in a frame (see `docs/STABILITY.md`).
- Engine modules touch `window` when imported: only import them from the client, inside an effect.
- `G.S` is null until `restore()` runs in `boot.js`. Anything that reads the save must come after it.
- Geometry cloned from `assets` is shared. Do not dispose it (`userData.shared`).
- The engine is plain JavaScript (typed only at `boot.d.ts`), so TypeScript will not catch
  mistakes in it. Run the playtests.
- Wind phase is integrated on purpose. Do not replace it with time-based phase or gusts will jump.
- Wear is off on Fast on purpose. Do not enable it there without measuring frame time.
