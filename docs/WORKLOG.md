# Work log — survival pass

1. Cloned `ravi3594444/games`, read the whole engine and both docs.
2. Researched agent game-dev practice, the LDoE loop and the Rust modeller (`RESEARCH.md`).
3. Ported the Vite app into Next.js; engine kept as plain JS under `src/game`, loaded client-side.
4. Wrote 30-odd models in Sculta: zombie, wolf, gear, resources, props.
5. Added items/gear/recipes, enemies and horde, melee and bow, hunting, durability, armour, XP and tasks,
   camps, supply drops, death pack, survival menu with 3D icons, hotbar, minimap, sneak, sorting.
6. Graphics stability fixes (`STABILITY.md`).
7. Cloud save, save codes and leaderboard on PostgreSQL.
8. Playtested headlessly, fixed what it showed, wrote these docs.
9. Looked at screenshots and remodelled the zombie and wolf (faces, ribs, clothes, shirt colours, fill light).
10. Added grid walls, stone wall, gate, repair, hunting rifle, touch layout and touch actions.

## Bugs found by playtesting and fixed
| Bug | Cause |
|---|---|
| Game failed to start | camps were placed (reading the save) before the save was loaded |
| You could survive at 0 health | food regeneration ran just before the death check |
| Zombies never attacked walls | pacing along a wall counted as progress; walls were treated as points |
| Night enemies were black holes | no light near the player, no self-light on creatures |
| Palisade looked like a black slab | flat dark vertex colour; rebuilt with textured logs |
| Backstabs impossible | enemies saw all round at close range |
| HUD overlaps | fixed positions; now stacked columns and narrow-screen rules |
| Zombies read as flat mannequins | plain shapes and very dark colours; remodelled |
| Bow drawn as a stick across the middle of the screen | held upright in front of the camera |
| A walled-in player could only get out by dismantling | no gate existed |
| Phone buttons covered the map and joystick | desktop positions reused on touch |

## Decisions
- **Keep the valley, story and Rosa.** The owner called it a good skeleton.
- **Zombies added,** although the original design excluded them: he asked for Last Day on Earth.
- **No accounts.** A random save code is enough for a single-player game.
- **Local save first,** cloud second, so the game never depends on the network.
- **Engine not converted to TypeScript.** Large risk, no gain for the player.
