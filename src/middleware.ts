import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends signed-out visitors to /login. This only checks that a session cookie exists;
 * every page and action verifies it properly on the server (src/lib/auth.ts).
 */
const PUBLIC = [/^\/login/, /^\/q\//, /^\/api\/webhooks\//, /^\/api\/qr\//, /^\/api\/session/, /^\/_next\//, /^\/favicon/];

export function middleware(req: NextRequest) {
  const preview = process.env.NEXT_PUBLIC_PREVIEW === "true";
  const has = req.cookies.get(preview ? "cb_preview_user" : "cb_session")?.value;
  const path = req.nextUrl.pathname;
  if (!has && !PUBLIC.some((r) => r.test(path))) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
