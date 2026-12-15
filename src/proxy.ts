import { NextResponse, type NextRequest } from "next/server";

// Not logged in and opening a portal/shop link (e.g. "view the bride's file" in Bracha's email)?
// → the login screen, then straight back to that page.
// (Only checks that a session cookie exists; the pages themselves verify it fully.)
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const cookie = pathname.startsWith("/admin") ? "admin_session" : "bride_session";
  if (request.cookies.has(cookie)) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Admin pages and the shop – not the old login addresses or document downloads (those answer 401 themselves).
  matcher: ["/admin", "/admin/((?!login|documents).*)", "/shop", "/shop/((?!login).*)"],
};
