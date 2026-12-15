import "server-only";
import { findAdminByEmail, loginAdmin } from "@/lib/admin-auth";
import { findBrideForLogin, startBrideSession } from "@/lib/bride-auth";

/*
 * One login screen for everyone ("התחברות"):
 *   - admins:  email + password            → /admin
 *   - brides:  email + ID number (from the form) → /shop, only once approved
 *
 * An ID number is a weak secret (family, schools, venues may know it), so around it:
 *   rate limits per device AND per email (in the action), Turnstile, approved files only,
 *   and a bride can never see documents or personal details – only the shop and her order.
 */

export type LoginResult = { ok: true; redirectTo: "/admin" | "/shop" } | { ok: false; error: string };

/** Where to go after login: the page they asked for (if it belongs to their area), else the area's home. */
export function safeNext(next: unknown, area: "/admin" | "/shop"): string {
  if (typeof next !== "string" || !next.startsWith(area) || next.startsWith("//") || next.includes("\\")) return area;
  return next;
}

const WRONG = 'דוא"ל או סיסמה שגויים';

export async function login(rawEmail: string, secret: string): Promise<LoginResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !secret) return { ok: false, error: WRONG };

  const admin = await findAdminByEmail(email);
  if (admin) {
    return (await loginAdmin(admin, secret)) ? { ok: true, redirectTo: "/admin" } : { ok: false, error: WRONG };
  }

  const bride = await findBrideForLogin(email, secret);
  if (!bride) return { ok: false, error: WRONG };

  // Credentials are right – now it's safe to say where the file stands.
  if (bride.status === "submitted") {
    return { ok: false, error: "הבקשה שלך עדיין בבדיקה. נעדכן אותך במייל ברגע שתאושר." };
  }
  if (bride.status === "rejected") {
    return { ok: false, error: "לצערנו הבקשה לא אושרה. לפרטים ניתן לפנות אלינו בכתובת שמופיעה במייל שקיבלת." };
  }
  await startBrideSession(bride.id);
  return { ok: true, redirectTo: "/shop" };
}
