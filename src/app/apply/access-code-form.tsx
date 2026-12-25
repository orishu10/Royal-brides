"use client";

import Image from "next/image";
import { ArchCard } from "@/components/arch-card";
import { useFormAction } from "@/lib/use-form-action";
import { submitAccessCode } from "./actions";

export function AccessCodeForm() {
  const [error, onSubmit, pending, offline] = useFormAction<string | null>(submitAccessCode, null);
  return (
    <ArchCard className="mx-auto mt-6">
    <form onSubmit={onSubmit}>
      <Image src="/brand/logo-rb.png" alt="" width={670} height={552} className="mx-auto h-12 w-auto" />
      <h1 className="mt-3 font-display text-3xl">טופס בקשה לזכאות</h1>
      <label htmlFor="code" className="mt-2 mb-4 block text-muted">
        נא להזין את קוד הכניסה לטופס
      </label>
      <input id="code" name="code" inputMode="numeric" autoComplete="off" required className="field text-center text-xl tracking-widest" />
      {(offline || error) && <p className="mt-2 text-sm text-red-700" role="alert">{offline ?? error}</p>}
      <button type="submit" disabled={pending} className="btn-primary mt-5 w-full">
        {pending ? "בודק..." : "כניסה"}
      </button>
    </form>
    </ArchCard>
  );
}
