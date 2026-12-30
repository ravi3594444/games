# Game design (survival layer)

Story, economy, needs and the four big projects are as in `ORIGINAL_DESIGN.md`. Changes and additions:

## Threats
| Creature | HP | Damage | Notes |
|---|---|---|---|
| Hollowed | 70 | 9 | slow by day, runs at night |
| Runner | 48 | 7 | fast, fragile |
| Brute | 260 | 24 | hard to stagger, breaks walls |
| Wolf | 55 | 8 | night, hunts in packs |

- Day 1 is quiet until 22:00. Ambient night spawns then grow with the day number.
- **Horde:** day 3, then every third day, from 21:00. Size 6 + 3 per previous horde (max 26), runners from the second, brutes from the second (max 3). Ends when all are dead or at dawn.
- The cabin door holds until beaten down. No sleeping while something is near or on a horde evening.
- Sneaking cuts detection; behind their backs you are nearly invisible; a strike on an unaware enemy does triple damage.

## Gear
Stone hatchet and pick to start; iron versions (workbench, level 3). Spear (reach), machete (speed, level 4),
bow (level 2, head shots ×2, arrows recoverable), hide vest (level 3, −40% damage), hunting rifle (level 5,
workbench; 95 damage, instant, needs bullets, alerts everything within 55 m). Bow and rifle share the ranged slot. All wear out.

## Defences
Palisade (220 HP), stone wall (650 HP), timber gate (260 HP, E opens and shuts), spike trap (14 damage per 0.6 s,
wears out), fence, lantern post. Walls and gates snap to a 2.4 m grid and turn in quarter turns. Damaged pieces can
be repaired for up to half their cost.

## Progression
XP to next level: 60 + 55 × (level − 1). Three daily tasks pay coins and XP. Levels refill health and energy
and unlock recipes.

## Loot
Camps restock after 3 days and are guarded. A supply drop falls every 3rd day, marked by orange smoke, guarded.

## Death
Half of every stack drops in a pack where you fell. You wake in the cabin, lose 20 coins, and the next horde is
pushed at least two days away.
