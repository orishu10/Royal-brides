import "server-only";
import { z } from "zod";

// All environment variables are read and validated here, in one place.
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  ADMIN_NOTIFY_EMAIL: z.string().email(),
  CRON_SECRET: z.string().min(20).optional(), // protects /api/cron/* (called by GitHub Actions)
  MAINTAINER_EMAIL: z.string().email().optional(), // receives server-error alerts
  TURNSTILE_SECRET_KEY: z.string().optional(), // Cloudflare Turnstile (anti-spam). Empty = check skipped.

  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("כלות מלכות <noreply@royalbrides.co.il>"),
  // Shown in every email footer (emails are no-reply)
  CONTACT_EMAIL: z.string().email().optional(),
  CONTACT_PHONE: z.string().optional(),

  R2_ACCOUNT_ID: z
    .string()
    .regex(/^[0-9a-f]{32}$/, "R2_ACCOUNT_ID must be the 32-character Cloudflare Account ID (not an access key)")
    .optional(),
  R2_ACCESS_KEY_ID: z
    .string()
    .regex(/^[0-9a-f]{32}$/, "R2_ACCESS_KEY_ID must be the 32-character Access Key ID")
    .optional(),
  R2_SECRET_ACCESS_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/, "R2_SECRET_ACCESS_KEY must be the 64-character Secret Access Key (not the 'Token value')")
    .optional(),
  R2_BUCKET: z.string().optional(),
});

// If R2 is used, all of its settings must be present.
const checked = schema.superRefine((e, ctx) => {
  if (e.R2_BUCKET && !(e.R2_ACCOUNT_ID && e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY)) {
    ctx.addIssue({ code: "custom", message: "R2_BUCKET is set, so R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are required" });
  }
});

let cached: z.infer<typeof schema> | undefined;

export function env() {
  if (!cached) {
    // Trim stray spaces/newlines from pasted values; treat empty strings as "not set".
    const raw = Object.fromEntries(
      Object.entries(process.env)
        .map(([k, v]) => [k, v?.trim()])
        .filter(([, v]) => v !== ""),
    );
    cached = checked.parse(raw);
  }
  return cached;
}
