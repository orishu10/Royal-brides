import "server-only";
import { timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "@/lib/db";
import type { Bride } from "@/lib/db/schema";
import { endSession, sessionUserId, startSession } from "@/lib/sessions";

// Brides log in with their email + the ID number they entered in the application form.
// (An ID number is not a strong secret – see lib/login.ts for the protections around it.)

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
  await startSession("bride", brideId, SESSION_TTL_MS);
}

export const getBride = cache(async (): Promise<Bride | null> => {
  const id = await sessionUserId("bride");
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
  await endSession("bride");
}
