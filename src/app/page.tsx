import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = { robots: { index: true, follow: false } };

// Home page – the layout of the original Wix site, with clear "register" / "log in" buttons.
export default function HomePage() {
  return (
    <main className="bg-photo-home flex min-h-dvh flex-col items-center px-6 py-10 text-center sm:py-14">
      <div className="flex w-full max-w-md flex-1 flex-col items-center justify-center">
        <Image
          src="/brand/logo-full.png"
          alt="Royal Brides – כלות מלכות"
          width={1091}
          height={992}
          priority
          className="h-auto w-56 sm:w-72"
        />

        <h1 className="mt-10 font-display text-[1.75rem] leading-snug text-gold-dark sm:text-3xl">
          כלה יקרה, ברוכה הבאה לכלות מלכות!
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted">
          אנו שמחים ומתרגשים ללוות אותך ברגעים המשמעותיים ביותר בחייך.
        </p>

        <Ornament className="my-9" />

        <div className="flex w-full flex-col gap-4">
          <Link href="/apply" className="btn-primary h-14 w-full">
            הרשמה
          </Link>
          <Link href="/login" className="btn-outline h-14 w-full text-[1.2rem]">
            התחברות
          </Link>
        </div>
        <p className="mt-4 text-sm text-muted">
          כלה חדשה? הירשמי כדי לבדוק את זכאותך. כבר אושרת? התחברי לבחירת המוצרים.
        </p>
      </div>

      <Link href="/privacy" className="mt-10 text-xs text-muted hover:underline">
        מדיניות פרטיות
      </Link>
    </main>
  );
}

/** Thin gold flourish divider, echoing the logo. */
function Ornament({ className = "" }: { className?: string }) {
  return (
    <div className={`flex w-full items-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px flex-1 bg-gradient-to-l from-gold/60 to-transparent" />
      <svg width="18" height="18" viewBox="0 0 18 18">
        <path d="M9 1 L11.5 9 L9 17 L6.5 9 Z" fill="none" stroke="#A18868" strokeWidth="1.2" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-r from-gold/60 to-transparent" />
    </div>
  );
}
