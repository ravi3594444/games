# Research notes

## Tools
- [wrong-nebula/sculta](https://github.com/wrong-nebula/sculta) — the "very small Rust Blender". **Used** for every GLB (version 0.6.0).
- [aertical17-byte/Ricreami](https://github.com/aertical17-byte/Ricreami) — Blender-style studio in Rust with MCP. Needs a Rust build; not used.
- Rust3D (Ekrem Edali) — full Blender alternative, needs Windows and a GPU; not usable in this sandbox.

## Making 3D games with AI agents
- [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) — director + gameplay / graphics / VFX / UI / QA skills.
- [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) — includes survival-crafting, game-feel, game-ai.
- [MengTo/Skills: build-threejs-enemy-systems](https://github.com/MengTo/Skills/blob/main/agent-skills/game-development/build-threejs-enemy-systems/SKILL.md) — data-driven enemies.

Only search summaries of these were read; the skills were not installed. Ideas taken:

| Idea | Here |
|---|---|
| Enemy definitions as data, runtime state separate | `TYPES` vs instances in `enemies.js` |
| Telegraph before damage | wind-up with raised arms |
| Game feel: trauma shake, hit-stop, feedback | `fx.js`, damage numbers, sounds |
| Deterministic test hooks and screenshot playtests | `?debug`, `scripts/playtest/` |
| Verify in the running game, not only by build | this found five real bugs (see WORKLOG) |

## Last Day on Earth loop (reference)
Gather → craft → build → defend (a periodic zombie horde that breaks weak walls) → loot events → level up to
unlock recipes. Also has separate map zones, bunkers, tiered walls on a grid, raids, pets and vehicles —
the last group is **not** built here yet.
