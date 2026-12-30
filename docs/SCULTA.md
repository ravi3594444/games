# 3D models with Sculta

[Sculta](https://github.com/wrong-nebula/sculta) (first named Forma) is a small pure-Rust headless
modeller made for AI agents, an alternative to scripting Blender. A short script becomes a checked,
watertight mesh, exported as GLB, with PNG previews and no GPU. It runs through `npx sculta-3d`.

All models are in one file: `assets/sculta/build.mjs`. The output is committed in `public/models/`, so
Sculta is **not** an app dependency.

```bash
node assets/sculta/build.mjs           # all
node assets/sculta/build.mjs wolf      # one
npx sculta-3d spec                     # language reference (also: --topic deform|curves|scene|uv)
npx sculta-3d render model.sculta --scene --view quad --out preview.png
```

## Conventions

- Sculta is Z-up; the GLB is Y-up. Creatures face −Y in the script, which is +Z in the game.
- Held items: grip at the origin, handle up Z, blade toward +X.
- Limbs are named parts with `| pivot((x,y,z))`. `RIGS` in `systems/assets.js` lists which parts move and which ride along (hand with arm, eyes with head). A new limb name must be added there.
- Colours come from `mat()`. The loader bakes them into vertex colours. Metalness above 0.3 → metal material; any emissive → glow material.
- An item's model file must have the same name as its key in `content/items.js`; the icon is rendered from it.

## Lessons

- `scale`, `color`, `box` and other built-ins cannot be redefined as material helpers.
- Always pass `--scene`, or only the last part is exported.
- Dark colours look far darker in the game's backlit evening than in Sculta's studio preview.
- For large flat surfaces (walls) the engine's textured `Builder` looks much better than vertex colour; the palisade uses it.
