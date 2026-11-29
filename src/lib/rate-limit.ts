import "server-only";
import { headers } from "next/headers";

// Simple in-memory rate limit (the app runs as a single server process on Render).
const hits = new Map<string, number[]>();

/**
 * true = allowed. Counts per visitor IP, or per `subject` when given (e.g. an email address,
 * so guessing one account's password is limited no matter how many devices are used).
 */
export async function rateLimit(bucket: string, limit: number, windowMs: number, subject?: string): Promise<boolean> {
  let who = subject;
  if (!who) {
    const h = await headers();
    who = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  }
  const key = `${bucket}:${who}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
  recent.push(now);
  hits.set(key, recent);
  // Forget old entries now and then so memory doesn't grow forever.
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (times[times.length - 1] < now - 60 * 60 * 1000) hits.delete(k);
  }
  return recent.length <= limit;
}
