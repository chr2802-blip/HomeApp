import { NextResponse, type NextRequest } from "next/server";

// The share target answers a POST with a redirect of its own, whoever is asking.
const PUBLIC_PATHS = ["/login", "/join/", "/patterns/share/receive"];

/**
 * Cheap cookie-presence gate so unauthenticated requests never reach a page render.
 * The cookie is actually verified in `getCurrentUser`, which runs on every page.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) return NextResponse.next();

  if (!request.cookies.has("homehub_session")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/homes/:path*",
    "/lists/:path*",
    "/tasks/:path*",
    "/meals/:path*",
    "/pantry/:path*",
    "/bars/:path*",
    "/baby/:path*",
    "/wardrobe/:path*",
    "/outfits/:path*",
    "/outfit-plan/:path*",
    "/knitting/:path*",
    "/yarn/:path*",
    "/patterns/:path*",
    "/recipes/:path*",
    "/admin/:path*",
    "/settings/:path*",
    "/profile/:path*",
  ],
};
