import type { Instrumentation } from "next";

// Runs once when the server starts: check the settings, so a wrong value fails the deploy
// (Render keeps the previous version running) instead of failing when a bride submits.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/lib/env");
  env();
}

// Called by Next.js for every unhandled server error (pages, actions, API routes).
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportServerError } = await import("@/lib/error-alerts");
  await reportServerError(err, { path: request.path, method: request.method });
};
