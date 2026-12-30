import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** One cloud save per anonymous player id. The score columns are copied out for the leaderboard. */
export const saves = pgTable(
  "saves",
  {
    playerId: text("player_id").primaryKey(),
    name: text("name").notNull().default("Woodcutter"),
    data: jsonb("data").notNull(),
    day: integer("day").notNull().default(1),
    level: integer("level").notNull().default(1),
    kills: integer("kills").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saves_rank_idx").on(t.day, t.level, t.kills)],
);
