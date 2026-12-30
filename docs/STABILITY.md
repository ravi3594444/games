# The "shutter"

The owner reported that the graphics sometimes shudder. These causes were found by reading the code.
They are fixed, but **not yet confirmed on his hardware** — motion cannot be judged from headless stills.

| Cause | Why it showed | Fix | Where |
|---|---|---|---|
| Auto quality resized the canvas **after** the frame was drawn | resizing clears the buffer, so a black frame reached the screen | resize is flagged and applied at the start of the next `render()` | `render/post.js` |
| Auto quality could bounce between sizes | repeated hitches as render targets were rebuilt | needs two slow windows to step down, ten calm ones to step up, never back to a size that was already too slow | `render/post.js` |
| Camera shake used `Math.random()` every frame | white noise looks like trembling | decaying "trauma" on smooth sines | `systems/fx.js` |
| Raw frame times drove motion | timer jitter became judder | light smoothing, bypassed on real changes | `game/loop.js` |
| Sun direction changed every frame | shadow edges crawled | direction steps each quarter game-hour; position snapping was already there | `game/loop.js` |
| Strong sharpening in the final pass | amplified shimmer on foliage | 0.45 → 0.22 | `render/post.js` |
| Near plane 0.12 | depth precision flicker far away | 0.16 | `core/renderer.js` |
| Moving creatures in the half-rate shadow map | their shadows would stutter | blob shadows instead | `systems/enemies.js` |
| First-use shader compiles | a freeze when something new appeared | warm-up draw during loading | `boot.js` |

## If it still shudders

1. Press `G` to pin **Fast**. If it stops, it is GPU load: see the performance step in `HANDOFF.md`.
2. If it only happens while turning: suspect meadow thinning (`updateMeadow`) or tree detail swaps (`updateTreeLOD`).
3. If water flickers: set `reflEvery: 1` on the preset.
4. If shadows flicker: set `shadowEvery: 1`.
5. Record Chrome's Performance panel and look for long tasks at the moment of the hitch.
