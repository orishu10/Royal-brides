import "server-only";
import { timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "@/lib/db";
import type { Bride } from "@/lib/db/schema";
import { createToken, verifyToken } from "@/lib/signed-token";

// Brides log in with their email + the ID number they entered in the application form.
// (An ID number is not a strong secret – see lib/login.ts for the protections around it.)

const COOKIE = "bride_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const normalizeId = (v: string) => v.replace(/\D/g, "").padStart(9, "0");

function sameId(a: string, b: string) {
  const x = Buffer.from(normalizeId(a));
  const y = Buffer.from(normalizeId(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * The open file matching this email AND ID number.
 * If there are several (re-applications), an active one (approved / ordered / pickup) wins, else the newest.
 */
export async function findBrideForLogin(email: string, idNumber: string): Promise<Bride | null> {
  if (!/\d{5,9}/.test(idNumber.replace(/\D/g, ""))) return null;
  const candidates = await db
    .select()
    .from(schema.brides)
    .where(and(eq(schema.brides.email, email.trim().toLowerCase()), isNull(schema.brides.archivedAt)))
    .orderBy(
      sql`case when ${schema.brides.status} in ('approved', 'ordered', 'pickup_scheduled') then 0 else 1 end`,
      desc(schema.brides.createdAt),
    );
  return candidates.find((b) => sameId(b.idNumber, idNumber)) ?? null;
}

export async function startBrideSession(brideId: string) {
  await db.insert(schema.events).values({ brideId, actor: "bride", type: "bride.logged_in" });
  (await cookies()).set(COOKIE, createToken(brideId, SESSION_TTL_MS), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_TTL_MS / 1000,
    path: "/",
  });
}

export const getBride = cache(async (): Promise<Bride | null> => {
  const id = verifyToken((await cookies()).get(COOKIE)?.value);
  if (!id) return null;
  const [bride] = await db.select().from(schema.brides).where(eq(schema.brides.id, id));
  return bride ?? null;
});

export async function requireBride(): Promise<Bride> {
  const bride = await getBride();
  if (!bride) redirect("/login");
  return bride;
}

export async function logoutBride() {
  (await cookies()).set(COOKIE, "", { maxAge: 0, path: "/" });
}
