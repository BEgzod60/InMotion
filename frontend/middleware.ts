import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends a signed-in visitor from the landing page straight to the app, before
 * anything is rendered, so there is no flash of the landing page and no
 * network round trip to wait for.
 *
 * "Signed in" here is only a routing hint: the backend sets the readable
 * `inmotion_csrf` cookie at sign-in (30 days, path /) and clears it on logout
 * and whenever a session turns out to be invalid. Real authorisation is still
 * enforced by the API — a stale hint just makes /app bounce back to the
 * sign-in modal, and that failed refresh clears the cookie.
 */
const SESSION_HINT_COOKIE = "inmotion_csrf";

export function middleware(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  // /app bounces here with ?auth=1 to reopen the sign-in modal, and a failed
  // OAuth round trip returns with ?auth_error — never redirect those back,
  // or the visitor would loop between the two pages.
  if (searchParams.has("auth") || searchParams.has("auth_error")) {
    return NextResponse.next();
  }

  if (request.cookies.has(SESSION_HINT_COOKIE)) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  return NextResponse.next();
}

export const config = { matcher: "/" };
