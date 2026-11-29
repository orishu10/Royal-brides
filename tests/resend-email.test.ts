import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string; html: string }[] = [];
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (email: { to: string; subject: string; html: string }) => {
    sent.push(email);
    return true;
  },
}));

const { db, schema } = await import("@/lib/db");
const { buildBrideEmail, sendBrideEmail, isResendable, RESENDABLE_TEMPLATES } = await import("@/lib/email/bride-emails");

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function bride(extra: Partial<typeof schema.brides.$inferInsert> = {}) {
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
      email: "resend@example.com",
      phone: "0521234567",
      address: "בני ברק",
      ...extra,
    })
    .returning();
  return b;
}

beforeEach(async () => {
  sent.length = 0;
  await db.delete(schema.events);
  await db.delete(schema.brides);
});

describe("resend email", () => {
  it("rebuilds the approval email from the file's current budget", async () => {
    const b = await bride({ status: "approved", budgetAgorot: 70000, budgetExpiresOn: future(20) });
    expect(await sendBrideEmail("bride_approved", b.id)).toEqual({ ok: true });
    expect(sent[0].to).toBe("resend@example.com");
    expect(sent[0].html).toContain("₪700");
    expect(sent[0].html).toContain("אין להשיב");
  });

  it("sends manager emails to the configured manager address", async () => {
    const b = await bride();
    await sendBrideEmail("application_new_admin", b);
    expect(sent[0].to).toBe("admin@example.com");
  });

  it("explains when an email doesn't apply to the file", async () => {
    const b = await bride(); // submitted, no order, no pickup
    expect(await buildBrideEmail("order_confirmation", b)).toEqual({ error: "לכלה אין הזמנה" });
    expect(await buildBrideEmail("pickup_scheduled", b)).toEqual({ error: "לא נקבע מועד איסוף" });
    expect(await buildBrideEmail("bride_approved", b)).toEqual({ error: "הבקשה אינה מאושרת כרגע" });
    expect(sent).toHaveLength(0);
  });

  it("only allows known templates (login codes are never resent)", () => {
    expect(isResendable("login_code")).toBe(false);
    expect(isResendable("bride_approved")).toBe(true);
    expect(Object.keys(RESENDABLE_TEMPLATES)).toHaveLength(8);
  });
});

describe("no-reply emails", () => {
  it("every email says it's automatic and shows contact details instead of 'reply to this email'", async () => {
    const t = await import("@/lib/email/templates");
    const all = [
      t.applicationReceivedEmail({ to: "a", firstName: "א" }),
      t.rejectedEmail({ to: "a", firstName: "א", reason: null }),
      t.pickupScheduledEmail({ to: "a", firstName: "א", when: "מחר", address: "כאן" }),
      t.pickupReminderEmail({ to: "a", firstName: "א", when: "מחר", address: "כאן" }),
      t.loginCodeEmail({ to: "a", code: "123456" }),
    ];
    for (const e of all) {
      expect(e.html).toContain("אין להשיב עליו");
      expect(e.html).toContain("bracha@bjs.co.il");
      expect(e.html).not.toMatch(/בהשבה|להשיב למייל/);
    }
  });
});
