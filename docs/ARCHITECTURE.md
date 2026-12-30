# Architecture

```
src/app/                 page, layout, game.css, api/{save,leaderboard,health}
src/db/                  Drizzle client and schema (one table: saves)
src/game/GameClient.tsx  the interface markup; React renders it once
src/game/boot.js         builds the world step by step, restores the save, starts the loop
src/game/core/           renderer, helpers, shared mutable state G
src/game/render/         textures, materials, fog, mesh builder, light pool, post + quality
src/game/world/          land, water, forest, meadow, cabin, truck, structures, Rosa, wildlife
src/game/game/           original systems: movement, tools, building, interaction, UI, input, sound, loop
src/game/content/        items.js — items, gear, recipes, loot tables (all balance data)
src/game/systems/        survival layer added in this pass
assets/sculta/build.mjs  3D model sources → public/models/*.glb
scripts/playtest/        headless gameplay tests
```

| System | Responsibility |
|---|---|
| `systems/assets.js` | load GLBs, bake to one draw call per limb, render inventory icons |
| `systems/enemies.js` | creature types, spawn director, horde, AI, melee/arrow damage, corpses |
| `systems/inventory.js` | gear, durability, damage taken, crafting, eating and healing |
| `systems/progression.js` | XP, levels, daily tasks; everything reports through `award()` |
| `systems/loot.js` | camps, supply drops, death pack |
| `systems/menu.js` | backpack / craft / build / tasks / journal |
| `systems/minimap.js` | map canvas |
| `systems/fx.js` | camera trauma, hit-stop, damage numbers, hurt flash, blob shadows |
| `systems/cloud.js` | player id, throttled cloud save, save codes, leaderboard |

## Frame

`loop.js` → `tick(dt)`: feel (hit-stop) → movement → needs → enemies → loot → camera → light → world
animation → HUD (every 0.15 s) → `render()` in `render/post.js`. The world pauses while a dialog is open.

## Saves

`G.S` is the whole saved game (about 1–3 KB). `save()` writes `localStorage` at once and queues a cloud
copy (at most one per 20 s, plus one on page hide). On load the newer of the two wins (`savedAt`).
Add new fields to `fresh()` in `game/state.js`; `adopt()` fills them into old saves.

Strings in a loaded save are stripped of `<` and `>` (`clean` in `state.js`), because a save code can carry
someone else's data into HTML menus.

Not saved: living creatures, arrows in flight, corpses.

## The UI

The DOM is driven directly by the engine to avoid React re-renders. Elements are found by id. Menus are
HTML strings with `data-a` actions handled by `openModal`.

## Performance rules

- Creatures: baked meshes, blob shadows instead of shadow casting, layer 1 (not in the lake reflection), at most 18 alive.
- Lights: the four-light pool plus one lantern that exists from boot (intensity 0 by day).
- New materials are drawn once during loading (`boot.js`) so they do not compile mid-game.
