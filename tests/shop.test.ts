import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Capture emails and cookies instead of sending / setting them.
const sent: { to: string; subject: string; html: string }[] = [];
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (email: { to: string; subject: string; html: string }) => {
    sent.push(email);
    return true;
  },
}));
const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => cookieJar.set(name, value),
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
  }),
}));

const { db, schema } = await import("@/lib/db");
const { placeOrder } = await import("@/lib/bride-workflow");
const { saveProduct } = await import("@/lib/products-admin");
const { login, safeNext } = await import("@/lib/login");
const { hashPassword } = await import("@/lib/password");

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function approvedBride(budgetShekels = 500, expiresOn = future(10)) {
  const [b] = await db
    .insert(schema.brides)
    .values({
      firstName: "רחל",
      lastName: "בדיקה",
      idNumber: "123456782",
      fatherName: "א",
      motherName: "ש",
      community: "גור",
      weddingDate: future(60),
      email: "shop@example.com",
      phone: "0521234567",
      address: "בני ברק",
      status: "approved",
      budgetAgorot: budgetShekels * 100,
      budgetExpiresOn: expiresOn,
    })
    .returning();
  return b;
}

async function product(name: string, price: number, opts: { sizes?: string; active?: boolean; stock?: number } = {}) {
  const res = await saveProduct(
    null,
    {
      name,
      category: "ביגוד",
      price: String(price),
      sizes: opts.sizes ?? "",
      stock: opts.stock == null ? "" : String(opts.stock),
      ...(opts.active !== false && { active: "on" }),
    },
    null,
  );
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  return res.id;
}

beforeEach(async () => {
  sent.length = 0;
  cookieJar.clear();
  await db.delete(schema.orderItems);
  await db.delete(schema.orders);
  await db.delete(schema.events);
  await db.delete(schema.brides);
  await db.delete(schema.products);
  await db.delete(schema.admins);
});

describe("placeOrder", () => {
  it("saves the order, moves the bride to 'ordered', emails bride + manager", async () => {
    const b = await approvedBride(500);
    const pot = await product("סט סירים", 160);
    const tights = await product("גרביונים", 10, { sizes: "S, M" });

    const res = await placeOrder(b.id, [
      { productId: pot, quantity: 2 },
      { productId: tights, size: "M", quantity: 3 },
    ]);
    expect(res).toEqual({ ok: true });

    const [after] = await db.select().from(schema.brides).where(eq(schema.brides.id, b.id));
    expect(after.status).toBe("ordered");
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.brideId, b.id));
    expect(order.totalAgorot).toBe(35000);
    expect(await db.select().from(schema.orderItems)).toHaveLength(2);
    expect(sent.map((e) => e.to)).toEqual(["shop@example.com", "admin@example.com"]);

    // can't order twice
    expect(await placeOrder(b.id, [{ productId: pot, quantity: 1 }])).toEqual({ ok: false, error: "כבר נשלחה הזמנה" });
  });

  it("rejects over-budget, expired, missing size, hidden product and bad quantity", async () => {
    const b = await approvedBride(100);
    const pot = await product("סט סירים", 160);
    const tights = await product("גרביונים", 10, { sizes: "S" });
    const hidden = await product("מוסתר", 5, { active: false });

    expect(await placeOrder(b.id, [{ productId: pot, quantity: 1 }])).toEqual({
      ok: false,
      error: "סכום ההזמנה גבוה מהסכום שהוקצב",
    });
    expect((await placeOrder(b.id, [{ productId: tights, quantity: 1 }])).ok).toBe(false);
    expect((await placeOrder(b.id, [{ productId: tights, size: "XXL", quantity: 1 }])).ok).toBe(false);
    expect((await placeOrder(b.id, [{ productId: hidden, quantity: 1 }])).ok).toBe(false);
    expect((await placeOrder(b.id, [{ productId: tights, size: "S", quantity: 0 }])).ok).toBe(false);
    expect((await placeOrder(b.id, [])).ok).toBe(false);

    const expired = await approvedBride(1000, "2020-01-01");
    expect(await placeOrder(expired.id, [{ productId: tights, size: "S", quantity: 1 }])).toEqual({
      ok: false,
      error: "תוקף הזכאות פג",
    });
    expect(await db.select().from(schema.orders)).toHaveLength(0);
  });
});

describe("stock", () => {
  it("is reduced by an order, and an order larger than the stock is refused", async () => {
    const b1 = await approvedBride(1000);
    const pot = await product("סט סירים", 100, { stock: 3 });
    expect(await placeOrder(b1.id, [{ productId: pot, quantity: 4 }])).toEqual({
      ok: false,
      error: 'נותרו רק 3 יחידות של "סט סירים". נא לעדכן את הכמות בסל.',
    });
    expect(await placeOrder(b1.id, [{ productId: pot, quantity: 2 }])).toEqual({ ok: true });
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, pot));
    expect(p.stock).toBe(1);
  });

  it("sending again after buying the last unit says the order was already sent", async () => {
    const b = await approvedBride(1000);
    const cart = [{ productId: await product("סט סירים", 100, { stock: 1 }), quantity: 1 }];
    expect(await placeOrder(b.id, cart)).toEqual({ ok: true });
    expect(await placeOrder(b.id, cart)).toEqual({ ok: false, error: "כבר נשלחה הזמנה" });
  });

  it("counts all sizes of a product together, and blocks a sold-out product", async () => {
    const b = await approvedBride(1000);
    const tights = await product("גרביונים", 10, { sizes: "S, M", stock: 2 });
    expect(
      (await placeOrder(b.id, [{ productId: tights, size: "S", quantity: 2 }, { productId: tights, size: "M", quantity: 1 }])).ok,
    ).toBe(false);
    const sold = await product("שמיכה", 0, { stock: 0 });
    expect(await placeOrder(b.id, [{ productId: sold, quantity: 1 }])).toEqual({ ok: false, error: '"שמיכה" אזל מהמלאי. נא להסיר אותו מהסל.' });
  });

  it("editing a product doesn't put back units ordered meanwhile", async () => {
    const b = await approvedBride(1000);
    const pot = await product("סט סירים", 100, { stock: 5 });
    const stock = async () => (await db.select().from(schema.products).where(eq(schema.products.id, pot)))[0].stock;
    const form = { name: "סט סירים", category: "ביגוד", price: "90", stock: "5", stockShown: "5", active: "on" }; // opened now
    await placeOrder(b.id, [{ productId: pot, quantity: 3 }]);
    expect((await saveProduct(pot, form, null)).ok).toBe(true);
    expect(await stock()).toBe(2);
    await saveProduct(pot, { ...form, stock: "10", stockShown: "2" }, null); // changed on purpose
    expect(await stock()).toBe(10);
    await saveProduct(pot, { ...form, stock: "", stockShown: "10" }, null);
    expect(await stock()).toBeNull();
  });

  it("empty stock = unlimited", async () => {
    const b = await approvedBride(10000);
    const pot = await product("סט סירים", 1);
    expect((await placeOrder(b.id, [{ productId: pot, quantity: 20 }])).ok).toBe(true);
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, pot));
    expect(p.stock).toBeNull();
  });
});

describe("saveProduct", () => {
  it("validates and normalizes option lists", async () => {
    const bad = await saveProduct(null, { name: "", category: "x", price: "-1" }, null);
    expect(bad.ok).toBe(false);
    const ok = await saveProduct(null, { name: "חולצה", category: "ביגוד", price: "49.9", sizes: "S, M,,M , L" }, null);
    if (!ok.ok) throw new Error("expected ok");
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, ok.id));
    expect(p.sizes).toEqual(["S", "M", "L"]);
    expect(p.priceAgorot).toBe(4990);
    expect(p.active).toBe(false); // checkbox not sent = hidden
  });
});

describe("login (one screen for brides and admins)", () => {
  it("an approved bride logs in with email + the ID number from the form", async () => {
    const b = await approvedBride();
    expect(await login(" Shop@Example.com ", "123456782")).toEqual({ ok: true, redirectTo: "/shop" });
    expect(cookieJar.has("bride_session")).toBe(true);
    const events = await db.select().from(schema.events).where(eq(schema.events.brideId, b.id));
    expect(events.map((e) => e.type)).toContain("bride.logged_in");
  });

  it("accepts the ID with or without leading zeros / separators, rejects a wrong one", async () => {
    await approvedBride();
    expect((await login("shop@example.com", "12345678-2")).ok).toBe(true);
    cookieJar.clear();
    expect(await login("shop@example.com", "123456789")).toEqual({ ok: false, error: 'דוא"ל או סיסמה שגויים' });
    expect(await login("nobody@example.com", "123456782")).toEqual({ ok: false, error: 'דוא"ל או סיסמה שגויים' });
    expect(cookieJar.has("bride_session")).toBe(false);
  });

  it("a bride still in review or rejected is told so, but not logged in", async () => {
    const b = await approvedBride();
    await db.update(schema.brides).set({ status: "submitted" }).where(eq(schema.brides.id, b.id));
    const r1 = await login("shop@example.com", "123456782");
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toContain("בבדיקה");
    await db.update(schema.brides).set({ status: "rejected" }).where(eq(schema.brides.id, b.id));
    expect((await login("shop@example.com", "123456782")).ok).toBe(false);
    expect(cookieJar.has("bride_session")).toBe(false);
  });

  it("admins log in on the same screen with their password", async () => {
    await db.insert(schema.admins).values({
      email: "bracha@example.com",
      name: "ברכה",
      role: "manager",
      passwordHash: await hashPassword("Correct-Pass-1"),
    });
    expect(await login("bracha@example.com", "Correct-Pass-1")).toEqual({ ok: true, redirectTo: "/admin" });
    expect(cookieJar.has("admin_session")).toBe(true);
    expect((await login("bracha@example.com", "wrong")).ok).toBe(false);
  });

  it("with several applications, logs into the active (approved) one", async () => {
    const approved = await approvedBride();
    await db.insert(schema.brides).values({ ...approved, id: undefined, status: "rejected", createdAt: new Date() });
    await login("shop@example.com", "123456782");
    const { getBride } = await import("@/lib/bride-auth");
    expect((await getBride())?.id).toBe(approved.id);
  });
});

describe("after-login redirect", () => {
  it("only goes back to pages inside the user's own area", () => {
    expect(safeNext("/admin/brides/123", "/admin")).toBe("/admin/brides/123");
    expect(safeNext("/shop", "/shop")).toBe("/shop");
    expect(safeNext("/admin/brides/123", "/shop")).toBe("/shop"); // a bride can't be sent into the portal
    expect(safeNext("//evil.com", "/admin")).toBe("/admin");
    expect(safeNext("https://evil.com", "/admin")).toBe("/admin");
    expect(safeNext(undefined, "/admin")).toBe("/admin");
  });
});
