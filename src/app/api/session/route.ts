import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ref } from "@/lib/db/repo";

export const dynamic = "force-dynamic";
const FIVE_DAYS = 5 * 24 * 3600 * 1000;

/**
 * Exchanges a Firebase ID token (from signing in on the login page) for an
 * httpOnly session cookie. Only staff with a profile in Firestore get a session.
 */
export async function POST(req: Request) {
  const { idToken } = await req.json().catch(() => ({}));
  if (typeof idToken !== "string") return NextResponse.json({ error: "Missing token" }, { status: 400 });
  try {
    const { adminAuth } = await import("@/lib/db/firestore");
    const decoded = await adminAuth().verifyIdToken(idToken);
    if (Date.now() / 1000 - decoded.auth_time > 5 * 60) return NextResponse.json({ error: "Sign in again" }, { status: 401 });
    const profile = (await ref()).profiles.find((p) => p.id === decoded.uid && p.active !== false);
    if (!profile) return NextResponse.json({ error: "This login has no staff profile yet. Ask your admin to add you." }, { status: 403 });
    const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: FIVE_DAYS });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: FIVE_DAYS / 1000 });
    return res;
  } catch {
    return NextResponse.json({ error: "Could not sign in" }, { status: 401 });
  }
}
