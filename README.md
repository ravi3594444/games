# Tarn Hollow

First-person survival in a mountain valley: gather, craft, build, hunt, trade, and hold the homestead
when the Hollowed come. three.js inside Next.js, PostgreSQL (Drizzle) for cloud saves.

**Start here if you are continuing the work: [HANDOFF.md](HANDOFF.md).**

## Play

- **Day:** fell trees, break boulders, forage, fish, hunt deer, search abandoned camps, chase supply drops.
- **Night:** walkers, runners and wolves. Every third night a horde, with brutes.
- **Week:** load Rosa's truck, pay the 900 debt, rebuild the sawmill, find your father's four pages.

| Key | Action |
|---|---|
| WASD, Shift, Space | walk, run, jump |
| Z | sneak (backstabs do triple damage) |
| Mouse, click / hold | look, strike, shoot |
| 1–6, wheel | axe, pickaxe, weapon, bow or rifle, rod, hands |
| E | interact |
| Q / F | bandage / eat |
| Tab or I, C, B, T, J | backpack, craft, build, tasks, journal |
| R / X | turn a placement / cancel or take down |
| M / N | map / mute |
| V / G / K / H | scenic view, graphics, screenshot, hide interface |

Touch devices get a stick and buttons.

## Develop

```bash
npx drizzle-kit push
npm run dev
```

## API

| Route | Method | Purpose |
|---|---|---|
| `/api/save?id=` | GET, DELETE | load or remove a cloud save |
| `/api/save` | PUT `{ id, data }` | upsert a save (120 KB limit) |
| `/api/leaderboard` | GET | top ten: name, day, level, kills |
| `/api/health` | GET | database check |
