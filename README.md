# Tarn Hollow

A first-person woodcutting and survival game in a procedurally built mountain valley. three.js, React and Vite. No image, model or audio files: everything is generated in code. The build is one self-contained `dist/index.html` that works offline.

```bash
npm install
npm run dev     # play locally
npm run build   # produces dist/index.html
```

## Controls
| Key | Action |
|---|---|
| WASD / arrows, Shift, Space | walk, run, jump |
| Mouse, click (hold) | look, use the tool |
| E | interact |
| 1 2 3 4, wheel | axe, pickaxe, hands, fishing rod |
| C / B / J | craft and eat / build / journal |
| R / X | turn a placement / cancel it, or take down a placed piece |
| V | back to the scenic camera |
| G | graphics: Auto, Fast, Balanced, Sharp |
| M / K / H | mute / screenshot / hide interface |

Touch screens get a stick and buttons.

## Layout
| Folder in `src/engine` | Contents |
|---|---|
| `core` | renderer, helpers, shared state |
| `render` | textures, materials, fog, mesh builder, light pool, post-processing and quality |
| `world` | land, water, forest, meadow, cabin, truck, buildings, Rosa, wildlife |
| `game` | movement, tools, building, interactions, delivery, interface, input, sound, frame loop |

`boot.js` builds the world. `src/App.tsx` holds the interface markup.

World units are metres, water is at y = 0 and the start view looks toward −z. Layout constants are in `world/land.js`; gather spots are in `world/spots.js`.

## Keeping it fast
- The terrain is split into tiles, so what is behind you is skipped, and only the valley floor is full detail.
- Shadows and the lake reflection are redrawn in turns, not every frame. The reflection is skipped when no water is in view.
- All lamps and fires share a pool of four lights, so placing one never recompiles shaders.
- The whole meadow is grown during loading, so walking never builds geometry.
- **Auto** graphics lowers the resolution when frames take too long and raises it again when there is room.

When you add things: don't add `PointLight`s (use `addEmitter` in `render/lights.js`), don't create geometry inside the frame loop, and give small details `layers.set(1)` to keep them out of the reflection.

## Testing status
Checked in headless Chromium with software rendering: screenshots of the world and its objects, a scripted run through chopping, mining, foraging, sleeping, crafting, trading, the four big projects, placing and removing pieces, fishing, the ending and save/restore, and a 26-day random soak with no errors.

**Not checked:** frame rate on real graphics hardware, sound by ear, mouse-look feel, and real touch devices.

From the start view, compared with the first single-file version: about 58% fewer triangles and 47% fewer draw calls per frame on the Balanced preset.

## Known limits
- No hunting, combat, weather or seasons.
- No free-form wall and floor building.
- Trees and deer do not collide with each other perfectly: a deer may brush through branches.
