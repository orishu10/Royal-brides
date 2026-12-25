export const OFFLINE_MESSAGE = "אין חיבור לאינטרנט. בדקי את החיבור ונסי שוב.";

/** Did calling the server fail because the connection dropped? (Browsers report that as a TypeError.) */
export function isConnectionError(e: unknown) {
  return !navigator.onLine || e instanceof TypeError || (e instanceof Error && e.message === "Connection closed.");
}

/** For server actions that return { ok, error }: a dropped connection becomes a normal error message. */
export async function orOffline<T>(call: Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await call;
  } catch (e) {
    if (isConnectionError(e)) return { ok: false, error: OFFLINE_MESSAGE };
    throw e;
  }
}
