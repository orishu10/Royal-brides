import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Bride } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { formatDate, formatDateTime, formatShekels, israelWeekday } from "@/lib/format";
import { getOrderForBride } from "@/lib/orders";
import { sendEmail, type Email } from "./send";
import {
  applicationReceivedEmail,
  approvedEmail,
  newApplicationAdminEmail,
  newOrderAdminEmail,
  orderConfirmationEmail,
  pickupReminderEmail,
  pickupScheduledEmail,
  rejectedEmail,
  type OrderLine,
} from "./templates";

/*
 * Every email about a bride's file is built here, from the file's CURRENT data.
 * Used both when the email is first sent and by the "resend" button in the admin portal,
 * so a resend is always exactly the same email.
 */

/** Emails that can be resent from the portal (label shown to the manager). Login codes are not resendable. */
export const RESENDABLE_TEMPLATES = {
  application_received: "אישור קבלת הבקשה (לכלה)",
  application_new_admin: "כלה חדשה (למנהלת)",
  bride_approved: "אישור הבקשה (לכלה)",
  bride_rejected: "דחיית הבקשה (לכלה)",
  order_confirmation: "אישור הזמנה (לכלה)",
  order_new_admin: "הזמנה חדשה (למנהלת)",
  pickup_scheduled: "מועד איסוף (לכלה)",
  pickup_reminder: "תזכורת איסוף (לכלה)",
} as const;

export type BrideEmailTemplate = keyof typeof RESENDABLE_TEMPLATES;

export function isResendable(t: unknown): t is BrideEmailTemplate {
  return typeof t === "string" && t in RESENDABLE_TEMPLATES;
}

export const pickupText = (d: Date) => `${israelWeekday(d)}, ${formatDateTime(d)}`;

async function orderLines(brideId: string) {
  const order = await getOrderForBride(brideId);
  if (!order) return null;
  const lines: OrderLine[] = order.items.map((i) => ({
    name: i.name,
    size: i.size,
    color: i.color,
    quantity: i.quantity,
    total: formatShekels(i.unitPriceAgorot * i.quantity),
  }));
  return { lines, total: formatShekels(order.totalAgorot) };
}

/** Builds the email, or explains why it can't be sent for this file right now. */
export async function buildBrideEmail(
  template: BrideEmailTemplate,
  bride: Bride,
): Promise<{ email: Email } | { error: string }> {
  const e = env();
  const fullName = `${bride.firstName} ${bride.lastName}`;
  const fileLink = `${e.APP_URL}/admin/brides/${bride.id}`;

  switch (template) {
    case "application_received":
      return { email: applicationReceivedEmail({ to: bride.email, firstName: bride.firstName }) };
    case "application_new_admin":
      return {
        email: newApplicationAdminEmail({
          to: e.ADMIN_NOTIFY_EMAIL,
          fullName,
          weddingDate: formatDate(bride.weddingDate),
          community: bride.community,
          link: fileLink,
        }),
      };
    case "bride_approved":
      if (bride.budgetAgorot == null || !bride.budgetExpiresOn) return { error: "הבקשה אינה מאושרת כרגע" };
      return {
        email: approvedEmail({
          to: bride.email,
          firstName: bride.firstName,
          amount: formatShekels(bride.budgetAgorot),
          expiresOn: formatDate(bride.budgetExpiresOn),
          shopLink: `${e.APP_URL}/shop`,
        }),
      };
    case "bride_rejected":
      if (bride.status !== "rejected") return { error: "הבקשה אינה במצב 'נדחתה'" };
      return { email: rejectedEmail({ to: bride.email, firstName: bride.firstName, reason: bride.rejectionReason }) };
    case "order_confirmation":
    case "order_new_admin": {
      const o = await orderLines(bride.id);
      if (!o) return { error: "לכלה אין הזמנה" };
      return {
        email:
          template === "order_confirmation"
            ? orderConfirmationEmail({ to: bride.email, firstName: bride.firstName, ...o })
            : newOrderAdminEmail({ to: e.ADMIN_NOTIFY_EMAIL, fullName, ...o, link: fileLink }),
      };
    }
    case "pickup_scheduled":
    case "pickup_reminder": {
      if (!bride.pickupAt) return { error: "לא נקבע מועד איסוף" };
      const p = { to: bride.email, firstName: bride.firstName, when: pickupText(bride.pickupAt), address: bride.pickupAddress ?? "" };
      return { email: template === "pickup_scheduled" ? pickupScheduledEmail(p) : pickupReminderEmail(p) };
    }
  }
}

/** Builds and sends a bride email (result is logged in the file's history by sendEmail). */
export async function sendBrideEmail(template: BrideEmailTemplate, brideOrId: Bride | string): Promise<{ ok: true } | { ok: false; error: string }> {
  const bride =
    typeof brideOrId === "string"
      ? (await db.select().from(schema.brides).where(eq(schema.brides.id, brideOrId)))[0]
      : brideOrId;
  if (!bride) return { ok: false, error: "הכלה לא נמצאה" };
  const built = await buildBrideEmail(template, bride);
  if ("error" in built) return { ok: false, error: built.error };
  const sent = await sendEmail(built.email, { brideId: bride.id, template });
  return sent ? { ok: true } : { ok: false, error: "השליחה נכשלה – הסיבה מופיעה בהיסטוריה" };
}
