import { existsSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DOCUMENTS } from "@/lib/application";

const cookieJar = new Map<string, string>();
let requestHeaders = new Headers();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => (value ? cookieJar.set(name, value) : cookieJar.delete(name)),
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
  }),
  headers: async () => requestHeaders,
}));

const { db, schema } = await import("@/lib/db");
const { submitApplication } = await import("@/lib/apply-service");
const { deleteBride, findFilesByEmail } = await import("@/lib/bride-deletion");
const { storage } = await import("@/lib/storage");
const { rateLimit } = await import("@/lib/rate-limit");
const { createToken, verifyToken } = await import("@/lib/signed-token");
const { startSession, sessionUserId, endSession } = await import("@/lib/sessions");

const HOUR = 3_600_000;

async function apply(email: string) {
  const files = Object.fromEntries(DOCUMENTS.map((d) => [d.kind, { name: "doc.pdf", data: Buffer.from("%PDF-1.4\n") }]));
  const res = await submitApplication(
    {
      firstName: "רחל", lastName: "בדיקה", idNumber: "123456782", phone: "0521234567", fatherName: "א", motherName: "ש",
      community: "גור", email, address: "בני ברק", privacyConsent: "on",
      weddingDate: new Date(Date.now() + 60 * 24 * HOUR).toISOString().slice(0, 10),
    },
    files,
  );
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  const docs = await db.select().from(schema.documents).where(eq(schema.documents.brideId, res.brideId));
  return { id: res.brideId, paths: docs.map((d) => path.join(process.cwd(), ".data/test/uploads", d.storageKey)) };
}

beforeEach(async () => {
  cookieJar.clear();
  requestHeaders = new Headers();
  await db.delete(schema.events);
  await db.delete(schema.brides);
  await db.delete(schema.admins);
});

describe("attempt limits", () => {
  it("count per visitor address set by the hosting", async () => {
    const attempt = (ip: string, forwarded: string) => {
      requestHeaders = new Headers({ "cf-connecting-ip": ip, "x-forwarded-for": forwarded });
      return rateLimit("t1", 2, HOUR);
    };
    expect(await attempt("203.0.113.1", "a")).toBe(true);
    expect(await attempt("203.0.113.1", "b")).toBe(true);
    expect(await attempt("203.0.113.1", "c")).toBe(false);
    expect(await attempt("203.0.113.2", "c")).toBe(true); // someone else
  });

  it("fall back to the entry added by the nearest proxy", async () => {
    const attempt = (forwarded: string) => {
      requestHeaders = new Headers({ "x-forwarded-for": forwarded });
      return rateLimit("t2", 1, HOUR);
    };
    expect(await attempt("a, 203.0.113.1")).toBe(true);
    expect(await attempt("b, 203.0.113.1")).toBe(false);
  });
});

describe("sessions", () => {
  it("a token is valid only for its own purpose", () => {
    const token = createToken("apply", "ok", HOUR);
    expect(verifyToken("apply", token)).toBe("ok");
    expect(verifyToken("admin", token)).toBeNull();
    expect(verifyToken("bride", token)).toBeNull();
  });

  it("logging out ends that session only", async () => {
    const [admin] = await db.insert(schema.admins).values({ email: "a@example.com", name: "א", role: "manager", passwordHash: "x" }).returning();
    await startSession("admin", admin.id, HOUR);
    const first = cookieJar.get("admin_session")!;
    await startSession("admin", admin.id, HOUR);
    const second = cookieJar.get("admin_session")!;

    await endSession("admin");
    expect(cookieJar.has("admin_session")).toBe(false);
    cookieJar.set("admin_session", second);
    expect(await sessionUserId("admin")).toBeNull();
    cookieJar.set("admin_session", first);
    expect(await sessionUserId("admin")).toBe(admin.id);
  });

  it("an expired session is refused", async () => {
    const { id } = await apply("s@example.com");
    await startSession("bride", id, HOUR);
    expect(await sessionUserId("bride")).toBe(id);
    await db.update(schema.sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await sessionUserId("bride")).toBeNull();
  });
});

describe("deleteBride", () => {
  it("removes her documents and rows, and nobody else's", async () => {
    const gone = await apply("gone@example.com");
    const stays = await apply("stays@example.com");
    await startSession("bride", gone.id, HOUR);
    expect(await findFilesByEmail(" Gone@example.com ")).toMatchObject([{ id: gone.id, documents: 7 }]);

    expect(await deleteBride(gone.id)).toEqual({ documents: 7 });
    expect(gone.paths.some(existsSync)).toBe(false);
    expect(stays.paths.every(existsSync)).toBe(true);
    expect((await db.select().from(schema.brides)).map((b) => b.id)).toEqual([stays.id]);
    expect(await db.select().from(schema.events).where(eq(schema.events.brideId, gone.id))).toEqual([]);
    expect(await sessionUserId("bride")).toBeNull();
    const [proof] = await db.select().from(schema.events).where(eq(schema.events.type, "bride.deleted"));
    expect(proof).toMatchObject({ brideId: null, payload: { documents: 7 } });
  });

  it("keeps her rows if a document can't be removed, so it can be retried", async () => {
    const { id } = await apply("retry@example.com");
    const remove = vi.spyOn(storage(), "remove").mockRejectedValueOnce(new Error("storage down"));
    await expect(deleteBride(id)).rejects.toThrow("storage down");
    expect(await findFilesByEmail("retry@example.com")).toMatchObject([{ documents: 7 }]);
    remove.mockRestore();
    expect(await deleteBride(id)).toEqual({ documents: 7 });
  });
});
