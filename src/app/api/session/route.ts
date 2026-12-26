import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { ref } from "@/lib/db/repo";

export const dynamic = "force-dynamic";
const FIVE_DAYS = 5 * 24 * 3600 * 1000;
const isDev = process.env.NODE_ENV !== "production";

export async function POST(req: Request) {
  const { idToken } = await req.json().catch(() => ({}));
  if (typeof idToken !== "string") return NextResponse.json({ error: "Missing token" }, { status: 400 });

  let step = "loading Firebase Admin (check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)";
  try {
    const { adminAuth } = await import("@/lib/db/firestore");
    const auth = adminAuth();

    step = "checking the login token (web and server keys must be from the same Firebase project; Mac clock must be correct)";
    const decoded = await auth.verifyIdToken(idToken);

    step = "reading staff profiles from Firestore (run npm run seed)";
    const profile = (await ref()).profiles.find((p) => p.id === decoded.uid && p.active !== false);
    if (!profile) return NextResponse.json({ error: "This login has no staff profile yet. Run npm run seed, or ask your admin to add you." }, { status: 403 });

    step = "creating the session (Authentication must be set up in Firebase)";
    const cookie = await auth.createSessionCookie(idToken, { expiresIn: FIVE_DAYS });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: FIVE_DAYS / 1000 });
    return res;
  } catch (e: any) {
    const detail = `${e?.code ? e.code + ": " : ""}${e?.message ?? String(e)}`.slice(0, 400);
    console.error(`Sign-in failed while ${step}:`, detail);
    return NextResponse.json({ error: isDev ? `Failed while ${step}. ${detail}` : "Could not sign in" }, { status: 401 });
  }
}