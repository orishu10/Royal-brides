import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Render pings this every few seconds. The plain check must NOT touch the database:
// Neon only sleeps (and stops counting compute hours) after 5 idle minutes, so a DB query
// here kept it awake 24/7 and used up the free monthly allowance.
// `?db=1` also checks the database — for a manual check only, not for a monitor.
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("db") !== "1") return Response.json({ ok: true });
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: true });
  } catch {
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
