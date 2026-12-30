import { eq } from "drizzle-orm";
import { db } from "@/db";
import { saves } from "@/db/schema";

export const dynamic = "force-dynamic";

const MAX_BYTES = 120_000;
const validId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9-]{16,64}$/.test(id);
const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!validId(id)) return bad("invalid id");
  try {
    const [row] = await db.select({ data: saves.data }).from(saves).where(eq(saves.playerId, id)).limit(1);
    return Response.json({ data: row?.data ?? null });
  } catch (e) {
    console.error("load failed", e);
    return bad("unavailable", 500);
  }
}

export async function PUT(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BYTES) return bad("save too large", 413);
  let body: { id?: unknown; data?: Record<string, unknown> };
  try {
    body = JSON.parse(text);
  } catch {
    return bad("invalid json");
  }
  const { id, data } = body ?? {};
  if (!validId(id) || !data || typeof data !== "object" || typeof data.inv !== "object") return bad("invalid save");
  const name = (typeof data.name === "string" ? data.name.replace(/[^\p{L}\p{N} _.'-]/gu, "").trim().slice(0, 20) : "") || "Woodcutter";
  const row = {
    name,
    data,
    day: int(data.day, 100_000),
    level: int(data.level, 999),
    kills: int(data.kills, 1_000_000),
    updatedAt: new Date(),
  };
  try {
    await db
      .insert(saves)
      .values({ playerId: id, ...row })
      .onConflictDoUpdate({ target: saves.playerId, set: row });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("save failed", e);
    return bad("unavailable", 500);
  }
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!validId(id)) return bad("invalid id");
  try {
    await db.delete(saves).where(eq(saves.playerId, id));
    return Response.json({ ok: true });
  } catch (e) {
    console.error("delete failed", e);
    return bad("unavailable", 500);
  }
}
