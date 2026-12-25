import "server-only";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { storage } from "@/lib/storage";

/** All files opened with this email (a bride who applied again has several). */
export async function findFilesByEmail(email: string) {
  return db
    .select({
      id: schema.brides.id,
      status: schema.brides.status,
      createdAt: schema.brides.createdAt,
      documents: count(schema.documents.id),
    })
    .from(schema.brides)
    .leftJoin(schema.documents, eq(schema.documents.brideId, schema.brides.id))
    .where(eq(schema.brides.email, email.trim().toLowerCase()))
    .groupBy(schema.brides.id)
    .orderBy(schema.brides.createdAt);
}

/**
 * Permanently deletes a bride: her stored documents, then her database rows (order, history and
 * sessions go with her). Documents go first: if one can't be removed this throws and the rows
 * stay, so it can simply be run again.
 */
export async function deleteBride(brideId: string): Promise<{ documents: number }> {
  const docs = await db
    .select({ key: schema.documents.storageKey })
    .from(schema.documents)
    .where(eq(schema.documents.brideId, brideId));
  for (const d of docs) await storage().remove(d.key);
  await db.transaction(async (tx) => {
    await tx.delete(schema.brides).where(eq(schema.brides.id, brideId));
    // Proof that the deletion was done, without personal data.
    await tx.insert(schema.events).values({ actor: "system", type: "bride.deleted", payload: { documents: docs.length } });
  });
  return { documents: docs.length };
}
