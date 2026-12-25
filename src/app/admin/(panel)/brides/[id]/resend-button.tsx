"use client";

import { useState, useTransition } from "react";
import { orOffline } from "@/lib/offline";
import { resendEmailAction } from "./actions";

/** "Resend" next to an email line in the file's history. */
export function ResendButton({ brideId, template, label }: { brideId: string; template: string; label: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);

  return (
    <span className="ms-2 inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(`לשלוח שוב את המייל "${label}"?`)) return;
          setResult(null);
          start(async () => {
            const res = await orOffline(resendEmailAction(brideId, template));
            setResult(res?.ok ? "✓ נשלח" : res?.error ?? "שגיאה");
          });
        }}
        className="min-h-8 rounded-full bg-sand px-3 text-xs font-bold text-ink hover:bg-line disabled:opacity-50"
      >
        {pending ? "שולחת..." : "שליחה מחדש"}
      </button>
      {result && <span className={`text-xs ${result.startsWith("✓") ? "text-sage-ink" : "text-red-700"}`}>{result}</span>}
    </span>
  );
}
