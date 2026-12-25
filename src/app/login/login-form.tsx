"use client";

import { useState } from "react";
import { ArchCard } from "@/components/arch-card";
import { HumanCheck } from "@/components/human-check";
import { useFormAction } from "@/lib/use-form-action";
import { loginAction, type LoginFormState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, submit, pending, offline] = useFormAction<LoginFormState>(loginAction, null);
  // Each anti-spam token works once: after a submit (the form data is already captured), get a fresh one.
  const [attempt, setAttempt] = useState(0);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    submit(e);
    setAttempt((n) => n + 1);
  };

  return (
    <ArchCard>
      <form onSubmit={onSubmit} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <h1 className="font-display text-3xl text-gold-dark">התחברות</h1>
        <div className="text-start">
          <label htmlFor="email" className="mb-1 block text-sm font-semibold">
            דוא&quot;ל
          </label>
          <input
            id="email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="username"
            required
            defaultValue={state?.email}
            className="field"
          />
        </div>
        <div className="text-start">
          <label htmlFor="password" className="mb-1 block text-sm font-semibold">
            סיסמה
          </label>
          <input id="password" name="password" type="password" dir="ltr" autoComplete="current-password" required className="field" />
          <p className="mt-1.5 text-sm text-muted">כלה? הסיסמה היא מספר תעודת הזהות שמילאת בטופס ההרשמה.</p>
        </div>
        <HumanCheck resetKey={attempt} />
        {(offline || state?.error) && (
          <p className="text-sm text-red-700" role="alert">
            {offline ?? state?.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? "רגע..." : "כניסה"}
        </button>
      </form>
    </ArchCard>
  );
}
