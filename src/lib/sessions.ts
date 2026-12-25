import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/lib/db";
import { createToken, verifyToken } from "@/lib/signed-token";

// Login sessions are rows in the "sessions" table, so logging out really ends them.
// The cookie holds only the signed session id.

type Kind = "admin" | "bride";
const COOKIE = { admin: "admin_session", bride: "bride_session" } as const;

export async function startSession(kind: Kind, userId: string, ttlMs: number) {
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date())); // tidy up old ones
  const [session] = await db
    .insert(schema.sessions)
    .values({ ...(kind === "admin" ? { adminId: userId } : { brideId: userId }), expiresAt: new Date(Date.now() + ttlMs) })
    .returning({ id: schema.sessions.id });
  (await cookies()).set(COOKIE[kind], createToken(kind, session.id, ttlMs), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ttlMs / 1000,
    path: "/",
  });
}

/** The id of the logged-in admin / bride, or null. */
export async function sessionUserId(kind: Kind): Promise<string | null> {
  const id = verifyToken(kind, (await cookies()).get(COOKIE[kind])?.value);
  if (!id) return null;
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.id, id), gt(schema.sessions.expiresAt, new Date())));
  return (kind === "admin" ? session?.adminId : session?.brideId) ?? null;
}

export async function endSession(kind: Kind) {
  const jar = await cookies();
  const id = verifyToken(kind, jar.get(COOKIE[kind])?.value);
  if (id) await db.delete(schema.sessions).where(eq(schema.sessions.id, id));
  jar.set(COOKIE[kind], "", { maxAge: 0, path: "/" });
}
