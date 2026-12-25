import "server-only";
import { headers } from "next/headers";

/**
 * The visitor's IP address. Render serves every request through Cloudflare, which sets
 * CF-Connecting-IP itself. X-Forwarded-For is only a fallback (e.g. local dev), and then
 * only its last entry, the one added by the nearest proxy.
 */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
