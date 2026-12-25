// The user flows. Hebrew strings are the site's own labels: if wording changes on purpose, update them here.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { devices, expect as baseExpect } from "@playwright/test";

const expect = baseExpect.configure({ timeout: 10_000 });

const PDF = { name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") };
const DOCS = ["bride_id", "bride_id_appendix", "parent_id", "parent_id_appendix", "death_certificate", "recommendation_letter", "wedding_invitation"];
const DAY = 86_400_000;
const israelDate = (days) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() + days * DAY));

const sara = { firstName: "שרה", lastName: "כהן", idNumber: "123456782", phone: "0527654321", email: "sara@example.com" };
const lea = { firstName: "לאה", lastName: "לוי", idNumber: "000000018", phone: "0521234567", email: "lea@example.com" };
const fullName = (p) => `${p.firstName} ${p.lastName}`;
const SOCKS = "גרביים לבדיקה"; // product created during the run: size + color + 1 in stock

const OFFLINE = "אין חיבור לאינטרנט. בדקי את החיבור ונסי שוב.";

export async function runFlows(rec, { admin, cronSecret, emailDir, uploadDir, deleteBride }) {
  const emails = (template, to) =>
    (existsSync(emailDir) ? readdirSync(emailDir) : [])
      .filter((f) => f.endsWith(`_${template}.html`))
      .map((f) => readFileSync(path.join(emailDir, f), "utf8"))
      .filter((html) => html.includes(`to: ${to} `));
  const expectEmail = (template, to, text = "", count = 1) => {
    const found = emails(template, to);
    expect(found, `"${template}" emails to ${to}`).toHaveLength(count);
    expect(found.at(-1)).toContain(text);
  };
  const button = (page, name) => page.getByRole("button", { name, exact: true });
  const heading = (page, name) => page.getByRole("heading", { name });

  async function login(page, email, password) {
    await page.goto("/login");
    await page.fill("#email", email);
    await page.fill("#password", password);
    await button(page, "כניסה").click();
  }
  async function enterCode(page) {
    await page.goto("/apply");
    await page.fill("#code", "06130");
    await button(page, "כניסה").click();
    await expect(page.getByText("שלב 1 מתוך 2")).toBeVisible();
  }
  async function fillDetails(page, person) {
    const values = { ...person, fatherName: "יעקב", motherName: "רבקה", address: "רחוב הנביאים 1, ירושלים", weddingDate: israelDate(90) };
    for (const [field, value] of Object.entries(values)) await page.fill(`#${field}`, value);
    await page.selectOption("#community", "ספרדי");
    await button(page, "המשך למסמכים").click();
    await expect(page.getByText("שלב 2 מתוך 2")).toBeVisible();
  }
  async function attachAndSend(page) {
    for (const kind of DOCS) await page.setInputFiles(`input[name=${kind}]`, PDF);
    await page.check("input[name=privacyConsent]");
    await button(page, "שליחת הבקשה").click();
    await expect(heading(page, "תודה על מילוי השאלון!")).toBeVisible();
  }
  async function openFile(page, person) {
    await page.goto(`/admin?q=${person.idNumber}`);
    await page.getByRole("link", { name: fullName(person) }).click();
    await expect(heading(page, fullName(person))).toBeVisible();
  }
  const card = (page, name) => page.locator("div.card", { has: page.locator(`div.font-display:text-is("${name}")`) });

  const guest = await rec.visitor();
  const bride = await rec.visitor();
  const bride2 = await rec.visitor();
  const manager = await rec.visitor();
  let saraFile; // "/admin/brides/<id>"
  let documentUrl;

  await rec.flow("Public pages", {}, async (step) => {
    await step("home page offers sign-up and login", guest, async () => {
      await guest.goto("/");
      await expect(guest.getByRole("link", { name: "הרשמה" })).toBeVisible();
      await expect(guest.getByRole("link", { name: "התחברות" })).toBeVisible();
      await rec.screen(guest, "home");
    });
    await step("privacy policy opens", guest, async () => {
      await guest.getByRole("link", { name: "מדיניות פרטיות" }).click();
      await expect(heading(guest, "מדיניות פרטיות")).toBeVisible();
    });
  });

  await rec.flow("Private areas are closed to visitors", {}, async (step) => {
    await step("admin and shop send visitors to login", guest, async () => {
      for (const url of ["/admin", "/admin/products", "/shop"]) {
        await guest.goto(url);
        await expect(guest).toHaveURL(`/login?next=${encodeURIComponent(url)}`);
      }
    });
    await step("a made-up session cookie is refused", guest, async () => {
      const forged = await rec.visitor();
      const value = "00000000-0000-0000-0000-000000000000.9999999999999.forged";
      await forged.context().addCookies(["admin_session", "bride_session"].map((name) => ({ name, value, url: rec.baseURL })));
      for (const url of ["/admin", "/shop"]) {
        await forged.goto(url);
        await expect(forged).toHaveURL("/login"); // no ?next= : the page itself refused it, not just the proxy
      }
      await forged.context().close();
    });
    await step("the form's access cookie is not a login", guest, async () => {
      const v = await rec.visitor();
      await enterCode(v);
      const { value } = (await v.context().cookies()).find((c) => c.name === "apply_access");
      await v.context().addCookies(["admin_session", "bride_session"].map((name) => ({ name, value, url: rec.baseURL })));
      for (const url of ["/admin", "/shop"]) {
        await v.goto(url);
        await expect(v).toHaveURL("/login");
      }
      await v.context().close();
    });
    await step("documents, applications and the daily job answer 401", guest, async () => {
      expect((await guest.request.get("/admin/documents/00000000-0000-0000-0000-000000000000")).status()).toBe(401);
      expect((await guest.request.post("/api/apply")).status()).toBe(401);
      expect((await guest.request.post("/api/cron/pickup-reminders")).status()).toBe(401);
    });
  });

  await rec.flow("Bride applies", {}, async (step) => {
    await step("a wrong form code is refused", bride, async () => {
      await bride.goto("/");
      await bride.getByRole("link", { name: "הרשמה" }).click();
      await bride.fill("#code", "00000");
      await button(bride, "כניסה").click();
      await expect(bride.getByText("הקוד שגוי")).toBeVisible();
    });
    await step("empty details cannot continue", bride, async () => {
      await enterCode(bride);
      await button(bride, "המשך למסמכים").click();
      await expect(bride.getByText("נא למלא שם פרטי")).toBeVisible();
    });
    await step("a wrong ID number is caught", bride, async () => {
      await bride.fill("#idNumber", "123456789");
      await button(bride, "המשך למסמכים").click();
      await expect(bride.getByText("מספר תעודת זהות לא תקין")).toBeVisible();
    });
    await step("typed details survive a page refresh", bride, async () => {
      await bride.fill("#firstName", sara.firstName);
      await bride.reload();
      await expect(bride.locator("#firstName")).toHaveValue(sara.firstName);
    });
    await step("missing documents and consent are flagged", bride, async () => {
      await fillDetails(bride, sara);
      await button(bride, "שליחת הבקשה").click();
      await expect(bride.getByText("נא לצרף קובץ")).toHaveCount(DOCS.length);
      await expect(bride.getByText("יש לאשר את מדיניות הפרטיות")).toBeVisible();
      await rec.screen(bride, "apply-documents");
    });
    await step("sends the application and returns home", bride, async () => {
      await attachAndSend(bride);
      await bride.getByRole("dialog").getByRole("link", { name: "חזרה לדף הבית" }).click();
      await expect(bride).toHaveURL("/");
    });
    await step("bride and manager get an email", bride, async () => {
      expectEmail("application_received", sara.email);
      expectEmail("application_new_admin", admin.email, fullName(sara));
    });
    await step("she cannot log in before approval", bride, async () => {
      await login(bride, sara.email, sara.idNumber);
      await expect(bride.getByText("הבקשה שלך עדיין בבדיקה")).toBeVisible();
    });
  });

  await rec.flow("Manager logs in", {}, async (step) => {
    await step("a wrong password is refused", manager, async () => {
      await login(manager, admin.email, "wrong-password");
      await expect(manager.getByText('דוא"ל או סיסמה שגויים')).toBeVisible();
    });
    await step("the right password opens the list of brides", manager, async () => {
      await login(manager, admin.email, admin.password);
      await expect(heading(manager, "כלות")).toBeVisible();
      await rec.screen(manager, "admin-list");
    });
  });

  await rec.flow("Manager edits products", { needs: ["Manager logs in"] }, async (step) => {
    await step("adds a product with a photo, size, color and stock", manager, async () => {
      await manager.goto("/admin/products");
      await manager.getByRole("link", { name: "+ מוצר חדש" }).click();
      await manager.fill("input[name=name]", SOCKS);
      await manager.selectOption("select[name=category]", "ביגוד");
      for (const [k, v] of Object.entries({ price: "30", sizes: "S, M", colors: "לבן", stock: "1" })) await manager.fill(`input[name=${k}]`, v);
      await manager.setInputFiles("input[name=image]", { name: "big.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(7_000_000) });
      await expect(manager.getByText("התמונה גדולה מדי")).toBeVisible();
      await expect(button(manager, "שמירה")).toBeDisabled();
      await manager.setInputFiles("input[name=image]", "public/brand/logo-rb.png");
      await button(manager, "שמירה").click();
      await expect(manager.getByRole("link", { name: SOCKS })).toBeVisible();
    });
    await step("hides a product", manager, async () => {
      await manager.getByRole("link", { name: "שמיכה" }).click();
      await manager.uncheck("input[name=active]");
      await manager.fill("textarea[name=description]", "א".repeat(501));
      await button(manager, "שמירה").click();
      await expect(manager.getByText("התיאור ארוך מדי")).toBeVisible();
      await manager.fill("textarea[name=description]", "שורה\n".repeat(100)); // 499 characters after trimming
      await button(manager, "שמירה").click();
      await expect(manager.locator("tr", { hasText: "שמיכה" })).toContainText("מוסתר");
      await rec.screen(manager, "admin-products");
    });
  });

  await rec.flow("Manager approves", { needs: ["Bride applies", "Manager logs in"] }, async (step) => {
    await step("finds the bride by ID number", manager, async () => {
      for (const page of ["1.5", "-1", "1e999", "x"]) expect((await manager.goto(`/admin?page=${page}`)).status(), page).toBe(200);
      await openFile(manager, sara);
      saraFile = new URL(manager.url()).pathname;
    });
    await step("opens a document", manager, async () => {
      await expect(manager.getByRole("link", { name: "צפייה" })).toHaveCount(DOCS.length);
      documentUrl = await manager.getByRole("link", { name: "צפייה" }).first().getAttribute("href");
      const res = await manager.request.get(documentUrl);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toBe("application/pdf");
    });
    await step("approves with a budget of ₪600", manager, async () => {
      await button(manager, "אישור הבקשה").click();
      await manager.fill("input[name=amount]", "600");
      await button(manager, "אישור ושליחת מייל").click();
      await expect(manager.getByText("הוקצב:")).toBeVisible();
      expectEmail("bride_approved", sara.email, "₪600");
      await rec.screen(manager, "admin-bride-file");
    });
    await step("resends the approval email from the history", manager, async () => {
      await manager.locator("li", { hasText: "מזל טוב! הבקשה שלך אושרה" }).getByRole("button", { name: "שליחה מחדש" }).click();
      await expect(manager.getByText("✓ נשלח")).toBeVisible();
      expectEmail("bride_approved", sara.email, "₪600", 2);
    });
  });

  await rec.flow("Bride orders", { needs: ["Manager approves", "Manager edits products"] }, async (step) => {
    await step("a wrong ID number is refused", bride, async () => {
      await login(bride, sara.email, lea.idNumber);
      await expect(bride.getByText('דוא"ל או סיסמה שגויים')).toBeVisible();
    });
    await step("losing the internet at login shows a message", bride, async () => {
      await bride.goto("/login");
      await bride.context().setOffline(true);
      await bride.fill("#email", sara.email);
      await bride.fill("#password", sara.idNumber);
      await button(bride, "כניסה").click();
      await expect(bride.getByText(OFFLINE)).toBeVisible();
      await bride.context().setOffline(false);
      await button(bride, "כניסה").click(); // what she typed is still there
      await expect(bride).toHaveURL("/shop");
      await button(bride, "יציאה").click();
      await expect(bride).toHaveURL("/");
    });
    await step("logs in and sees her budget", bride, async () => {
      await login(bride, sara.email, sara.idNumber);
      await expect(bride.getByText("נותר לך לבחירה")).toBeVisible();
      await expect(bride.getByText("מתוך ₪600")).toBeVisible();
    });
    await step("sees the new product's photo, not the hidden product", bride, async () => {
      const photo = card(bride, SOCKS).locator("img");
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(() => photo.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      const src = await photo.evaluate((img) => img.currentSrc);
      const res = await bride.request.get(src, { headers: { accept: "image/webp" } }); // as browsers do
      expect(res.headers()["content-type"], "photo is resized and compressed").toBe("image/webp");
      await expect(card(bride, "שמיכה")).toHaveCount(0);
      await rec.screen(bride, "shop");
    });
    await step("must choose size and color, and cannot exceed the stock", bride, async () => {
      const socks = card(bride, SOCKS);
      await expect(socks.getByRole("button")).toBeDisabled();
      await socks.getByLabel("מידה").selectOption("M");
      await socks.getByLabel("צבע").selectOption("לבן");
      await socks.getByRole("button").click();
      await expect(socks.getByRole("button")).toHaveText("כל המלאי בסל");
    });
    await step("cannot exceed the budget", bride, async () => {
      await card(bride, "סט כלי מיטה").getByRole("button").click(); // ₪500, leaves ₪70
      await expect(card(bride, "מכשיר פנקייק").getByRole("button")).toHaveText("חורג מהסכום");
      await expect(card(bride, "מכשיר פנקייק").getByRole("button")).toBeDisabled();
    });
    await step("the cart survives a page refresh", bride, async () => {
      await bride.reload();
      await expect(bride.getByRole("button", { name: "הסל שלי (2)" })).toBeVisible();
    });
    await step("Escape closes the cart", bride, async () => {
      await bride.getByRole("button", { name: "הסל שלי (2)" }).click();
      await expect(bride.getByRole("dialog", { name: "הסל שלי" })).toBeVisible();
      await bride.keyboard.press("Escape");
      await expect(bride.getByRole("dialog")).toHaveCount(0);
    });
    await step("losing the internet keeps the order in the cart", bride, async () => {
      await bride.getByRole("button", { name: "הסל שלי (2)" }).click();
      await bride.context().setOffline(true);
      await button(bride, "שליחת הזמנה").click();
      await expect(bride.getByText(OFFLINE)).toBeVisible();
      await rec.screen(bride, "shop-offline");
      await bride.context().setOffline(false);
    });
    await step("sends the order", bride, async () => {
      await rec.screen(bride, "shop-cart");
      await button(bride, "שליחת הזמנה").click();
      await expect(heading(bride, "תודה שרכשת!")).toBeVisible();
      await button(bride, "לצפייה בהזמנה").click();
      await expect(heading(bride, "ההזמנה שלך")).toBeVisible();
      await expect(bride.getByText("₪530")).toBeVisible();
    });
    await step("bride and manager get an email", bride, async () => {
      expectEmail("order_confirmation", sara.email, "₪530");
      expectEmail("order_new_admin", admin.email, fullName(sara));
    });
    await step("the ordered unit left the stock", manager, async () => {
      await manager.goto("/admin/products");
      await expect(manager.locator("tr", { hasText: SOCKS })).toContainText("אזל");
    });
    await step("she cannot open documents or the admin portal", bride, async () => {
      expect((await bride.request.get(documentUrl)).status()).toBe(401);
      await bride.goto("/admin");
      await expect(bride).toHaveURL("/shop"); // sent back to her own area
    });
  });

  await rec.flow("Pickup and closing", { needs: ["Bride orders"] }, async (step) => {
    const when = `${israelDate(1)}T11:00`;
    await step("manager schedules pickup for tomorrow", manager, async () => {
      await manager.goto(saraFile);
      await manager.fill("input[name=pickupAt]", when);
      await manager.fill("textarea[name=address]", "רחוב הרב קוק 12, בני ברק");
      await button(manager, "שמירה ושליחת מייל").click();
      await expect(button(manager, "שינוי מועד האיסוף")).toBeVisible();
      expectEmail("pickup_scheduled", sara.email, "רחוב הרב קוק 12");
    });
    await step("bride sees time and place", bride, async () => {
      await bride.goto("/shop");
      await expect(bride.getByText("מועד האיסוף:")).toContainText("11:00");
      await expect(bride.getByText("רחוב הרב קוק 12")).toBeVisible();
      await rec.screen(bride, "shop-order");
    });
    await step("the daily job sends one reminder, once", manager, async () => {
      const run = async () => (await manager.request.post("/api/cron/pickup-reminders", { headers: { authorization: `Bearer ${cronSecret}` } })).json();
      expect(await run()).toEqual({ ok: true, sent: 1 });
      expect(await run()).toEqual({ ok: true, sent: 0 });
      expectEmail("pickup_reminder", sara.email, "11:00");
    });
    await step("manager closes the file into the archive", manager, async () => {
      await manager.reload();
      await button(manager, "ההזמנה נאספה – סגירת התיק").click();
      await expect(manager.getByText("התיק נסגר ב-")).toBeVisible();
      await manager.goto("/admin?tab=archive");
      await expect(manager.getByRole("link", { name: fullName(sara) })).toBeVisible();
    });
  });

  await rec.flow("Rejected application", { needs: ["Bride applies", "Manager logs in"] }, async (step) => {
    await step("a second bride applies", bride2, async () => {
      await enterCode(bride2);
      await fillDetails(bride2, lea);
      await attachAndSend(bride2);
    });
    await step("manager rejects with a reason", manager, async () => {
      await openFile(manager, lea);
      await button(manager, "דחיית הבקשה").click();
      await manager.fill("textarea[name=reason]", "חסר מסמך");
      await button(manager, "דחייה ושליחת מייל").click();
      await expect(manager.getByText("נדחתה: חסר מסמך")).toBeVisible();
      expectEmail("bride_rejected", lea.email, "חסר מסמך");
    });
    await step("she cannot log in", bride2, async () => {
      await login(bride2, lea.email, lea.idNumber);
      await expect(bride2.getByText("לצערנו הבקשה לא אושרה")).toBeVisible();
    });
  });

  await rec.flow("Email link to a bride's file", { needs: ["Manager approves"] }, async (step) => {
    await step("asks for login, then opens that file", guest, async () => {
      await guest.goto(saraFile);
      await expect(guest).toHaveURL(/\/login\?next=/);
      await guest.fill("#email", admin.email);
      await guest.fill("#password", admin.password);
      await button(guest, "כניסה").click();
      await expect(guest).toHaveURL(saraFile);
    });
    await step("logout ends the session", guest, async () => {
      const before = (await guest.context().cookies()).find((c) => c.name === "admin_session");
      await button(guest, "יציאה").click();
      await expect(guest).toHaveURL(/\/login/);
      await guest.goto("/admin");
      await expect(guest).toHaveURL(/\/login\?next=/);
      await guest.context().addCookies([before]); // the old cookie no longer works either
      await guest.goto("/admin");
      await expect(guest).toHaveURL("/login");
    });
  });

  await rec.flow("Attempt limit", {}, async (step) => {
    await step("form code attempts are limited per visitor", guest, async () => {
      const v = await rec.visitor();
      let n = 0;
      await v.route("**/apply", (route) =>
        route.continue({ headers: { ...route.request().headers(), "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": `198.51.100.${++n}` } }),
      );
      await v.goto("/apply");
      for (let i = 0; i < 11; i++) {
        await v.fill("#code", `9${i}`);
        const done = v.waitForResponse((r) => r.request().method() === "POST");
        await button(v, "כניסה").click();
        await (await done).finished();
        await expect(button(v, "כניסה")).toBeEnabled();
      }
      await expect(v.getByText("יותר מדי ניסיונות")).toBeVisible();
      await v.context().close();
    });
  });

  await rec.flow("Deleting a bride", { needs: ["Rejected application"] }, async (step) => {
    await step("removes her file and her documents", manager, async () => {
      const stored = () => readdirSync(path.join(uploadDir, "documents")).length;
      const before = stored();
      deleteBride(lea.email);
      expect(stored()).toBe(before - DOCS.length);
      await manager.goto(`/admin?q=${lea.idNumber}`);
      await expect(manager.getByText("לא נמצאו תוצאות")).toBeVisible();
    });
  });

  await rec.flow("Phone layout", {}, async (step) => {
    const phone = await rec.visitor(devices["iPhone 14"]);
    const fits = async (name) => {
      const extra = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await rec.screen(phone, `phone-${name}`);
      expect(extra, "pixels wider than the screen").toBeLessThanOrEqual(0);
    };
    await step("home page fits", phone, async () => {
      await phone.goto("/");
      await fits("home");
    });
    await step("application form fits", phone, async () => {
      await enterCode(phone);
      await fits("apply");
    });
    await step("admin list fits", phone, async () => {
      await login(phone, admin.email, admin.password);
      await expect(heading(phone, "כלות")).toBeVisible();
      await fits("admin");
    });
  });
}
