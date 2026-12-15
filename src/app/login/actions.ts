"use server";

import { redirect } from "next/navigation";
import { login, safeNext } from "@/lib/login";
import { rateLimit } from "@/lib/rate-limit";
import { verifyHuman } from "@/lib/turnstile";

export type LoginFormState = { error: string; email: string } | null;

export async function loginAction(_prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const secret = String(formData.get("password") ?? "");
  const minutes15 = 15 * 60 * 1000;

  if (!(await rateLimit("login-ip", 20, minutes15)) || !(await rateLimit("login-email", 8, minutes15, email.toLowerCase()))) {
    return { email, error: "יותר מדי ניסיונות. נסי שוב בעוד כמה דקות." };
  }
  if (!(await verifyHuman(formData.get("cf-turnstile-response")))) {
    return { email, error: "אימות האבטחה נכשל. נא לנסות שוב." };
  }

  const result = await login(email, secret);
  if (!result.ok) return { email, error: result.error };
  redirect(safeNext(formData.get("next"), result.redirectTo));
}
