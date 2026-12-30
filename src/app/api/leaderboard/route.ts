import { desc } from "drizzle-orm";
import { db } from "@/db";
import { saves } from "@/db/schema";

export const dynamic = "force-dynamic";

/* Public: names and scores only, never player ids or save data. Scores are client-reported. */
export async function GET() {
  try {
    const rows = await db
      .select({ name: saves.name, day: saves.day, level: saves.level, kills: saves.kills })
      .from(saves)
      .orderBy(desc(saves.day), desc(saves.level), desc(saves.kills))
      .limit(10);
    return Response.json({ rows });
  } catch (e) {
    console.error("leaderboard failed", e);
    return Response.json({ rows: [] }, { status: 500 });
  }
}
