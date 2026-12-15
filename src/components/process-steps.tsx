import type { Bride } from "@/lib/db/schema";

// Where a bride's file stands in the process, and what happens next (shown in the admin bride file).
const STEPS = ["הבקשה התקבלה", "אושרה", "הכלה הזמינה", "נקבע איסוף", "נאסף – תיק סגור"] as const;

function currentStep(b: Pick<Bride, "status" | "archivedAt">): number {
  if (b.archivedAt && b.status === "pickup_scheduled") return 4;
  return { submitted: 0, rejected: 0, approved: 1, ordered: 2, pickup_scheduled: 3 }[b.status];
}

const NEXT: Record<number, string> = {
  0: "יש לבדוק את הפרטים והמסמכים, ולאשר (עם סכום ותוקף) או לדחות.",
  1: "הכלה קיבלה מייל אישור. כעת היא נכנסת לאתר בכפתור \"התחברות\" (מייל + מספר ת\"ז), בוחרת מוצרים ושולחת הזמנה.",
  2: "יש לקבוע מועד איסוף (תאריך, שעה וכתובת) – הכלה תקבל מייל, ותזכורת יום לפני.",
  3: "לאחר שהכלה אספה את ההזמנה – יש לסגור את התיק.",
  4: "התהליך הסתיים.",
};

export function ProcessSteps({ bride }: { bride: Pick<Bride, "status" | "archivedAt"> }) {
  if (bride.status === "rejected") {
    return <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm">הבקשה נדחתה. ניתן לאשר אותה מחדש, או לסגור את התיק.</p>;
  }
  const step = currentStep(bride);
  return (
    <div className="mb-4">
      <ol className="flex gap-1" aria-label="שלבי התהליך">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1" aria-current={i === step ? "step" : undefined}>
            <div className={`h-1.5 rounded-full ${i <= step ? "bg-gold" : "bg-sand/70"}`} />
            <div className={`mt-1 text-[11px] leading-tight ${i === step ? "font-bold text-ink" : "text-muted"}`}>{label}</div>
          </li>
        ))}
      </ol>
      <p className="mt-3 rounded-lg bg-cream p-3 text-sm">
        <b>השלב הבא: </b>
        {NEXT[step]}
      </p>
    </div>
  );
}
