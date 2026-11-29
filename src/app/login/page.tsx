import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { getBride } from "@/lib/bride-auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "התחברות | כלות מלכות" };

// One login screen for brides (email + ID number) and admins (email + password).
export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  if (await getBride()) redirect("/shop");
  return (
    <main className="bg-photo-soft flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <Link href="/" aria-label="לדף הבית">
        <Image src="/brand/logo-rb.png" alt="" width={670} height={552} className="mb-5 h-auto w-20" />
      </Link>
      <LoginForm />
      <Link href="/" className="mt-6 text-sm text-gold-dark hover:underline">
        → חזרה לדף הבית
      </Link>
    </main>
  );
}
