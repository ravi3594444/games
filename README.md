# Tarn Hollow

A first-person woodcutting and survival game in a procedurally built mountain valley. Everything is in `index.html`: three.js 0.170.0 from jsDelivr (needs internet), no image, model or audio files.

## Run
Open `index.html` in a desktop browser with WebGL2 (Chrome, Edge, Firefox, Safari 16+). The first load builds the world and takes a few seconds.
If something fails, a red box at the top shows the error.

## Status (read this first)
**The code has been written and reviewed by reading only. It has not been run in a browser yet.** No screenshot, console or frame-rate check has been done. The first job for the next person or agent is:

1. Open it, open the browser console, fix any errors.
2. Take screenshots (press **K**) in a wide window and a 9:16 window.
3. Check: the cabin and waterfall are both clearly visible from the start view; mountains fill the upper third; nothing floats; no tree stands in water or on the cliff.
4. Measure frame rate. Target is 30 fps on a laptop with a graphics card.
5. Walk through every item in the test list below.

### Test list
- Walk around the lake to the cabin, open the door, go in, sleep, use workbench and stove
- Chop a tree until it falls; mine a boulder; pick berries and mushrooms; fish
- Truck arrives on day 1 after a few seconds; load, buy, sell, pay, send away
- Build the footbridge, cross the river, then build the sawmill, woodshed and tower
- Place each small build item; reload the page and confirm the save restores

## Controls
| Key | Action |
|---|---|
| WASD / arrows, Shift, Space | walk, run, jump |
| Mouse, click | look, use the tool |
| E | interact |
| 1 2 3 4 | axe, pickaxe, hands, fishing rod |
| C / B / J | craft and eat / build / journal |
| R / X | turn / cancel a placement |
| V | back to the scenic camera |
| G | graphics: Fast, Balanced, Sharp |
| K / H | save screenshot / hide interface |

Touch screens get a stick and buttons.

## Rendering: the ten techniques
| Technique | Where in `index.html` |
|---|---|
| Displacement, 560×560 grid, dense near start | `landHeight`, `buildTerrain`, `ridged`, `fbm`; cliff is a separate mesh in `buildCliff` |
| Procedural ground textures and bump | `makeNoiseTex`, `terrainMat` |
| Alpha-cut spruce branches, 25 rings | `branchTexture`, `spruceGeo` |
| Instancing, chunks, level of detail | `buildForest`, `makeCell`, `buildStones` |
| 4096 soft shadow map, cool fill | `sun`, `hemi`, `followShadow` |
| Subsurface scattering | `foliageMat` |
| Planar reflection | `renderReflection`, `buildWater` |
| Animated normals, stronger at the fall | water fragment shader |
| Volumetric lake mist and distance haze | `THREE.ShaderChunk.fog_fragment` override (`fog.near` carries time, `fog.far` carries daylight) |
| Emissive and small bloom | `M.glow`, `M.lamp`, `brightM`, `blurM` |
| ACES, sRGB, grade | `finalM` |

## World layout (metres, water at y = 0, camera looks toward −z)
Start (0, 31) · Cabin (−15.5, −21) · Dock z = −17 · Cliff x −14…44, z ≈ −79 · Waterfall x = 13 · River from the east side of the lake · Road from the west · Footbridge (54, −6).
Constants: `CABIN`, `DOCK`, `FALL`, `RIVER`, `ROAD`, `BRIDGE`, `SITES`.

## Assets built in code
- **Land:** mountains with snow, hills, cliff, shore, lake bed, road with ruts
- **Water:** lake, river, two-layer waterfall, spray, foam
- **Plants:** 3 spruce shapes (3 detail levels), trunks, stumps, 4 grass tufts, 4 flowers, reeds, berry bushes, mushrooms
- **Rocks and wood:** shore stones, mineable boulders, fallen logs, wood chips
- **Cabin:** log walls, stone foundation, shingle roof, chimney and smoke, windows, swinging door, porch, firewood, barrel, bed, table, chair, stove, shelves, jars, chest, rug, hung tools, workbench
- **Lakeside:** dock, rope-wrapped posts, lanterns, rowboat
- **Vehicle:** timber truck with treaded wheels, cargo logs, log landing and sign
- **Buildables:** campfire, fence, lantern post, bench, crate, footbridge, water sawmill, woodshed, lookout tower
- **Held:** hand, axe, pickaxe, fishing rod, float

## Known limits
- Rosa, the driver, is only in text: there is no character model.
- No animals and no enemies.
- Placed items cannot be removed. Crates have no storage screen.
- Mined boulders do not come back. Trees regrow after 12 days.
- Stumps and the sawmill's wheel axle are not solid.
- The woodshed's 20% bonus and the sawmill's 4 planks are the only building effects with game numbers besides fire warmth.
- Sun shadows cover about 68 m around the view; mountain shade is baked into the terrain.

## Suggested next work
1. Fix whatever the first real run shows (highest priority).
2. Rosa and a player body with simple animation.
3. Deer and birds; wolves at night if combat is wanted.
4. Removable and snapping building pieces (walls, floors) for free house building.
5. Weather and seasons, with first snow as the story deadline.
6. Split `index.html` into modules once it is stable.

## Publishing to GitHub
This was not pushed: the authoring environment had no git or shell. From the folder holding these files:

```bash
git clone https://github.com/ravi3594444/games.git
mkdir -p games/tarn-hollow
cp index.html README.md GAME_DESIGN.md games/tarn-hollow/
cd games
git add tarn-hollow
git commit -m "Add Tarn Hollow: woodcutter survival game"
git push
```

Sign in when git asks. Never put an access token in a file or a chat.
