import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isPreview, PREVIEW_COOKIE } from "./preview/flag";
import { ref } from "./db/repo";
import type { Hospital, Profile, Role } from "./types";

export const SESSION_COOKIE = "cb_session";

/** Returns the signed-in staff member's uid, or null. Verifies the Firebase session cookie. */
export async function currentUid(): Promise<string | null> {
  const jar = cookies();
  if (isPreview()) return jar.get(PREVIEW_COOKIE)?.value ?? null;
  const cookie = jar.get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  try {
    const { adminAuth } = await import("./db/firestore");
    const decoded = await adminAuth().verifySessionCookie(cookie, false);
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function getSession() {
  const uid = await currentUid();
  if (!uid) redirect("/login");
  const r = await ref();
  const profile = r.profiles.find((p) => p.id === uid && p.active !== false);
  if (!profile) redirect("/login?error=no-profile");
  return { profile: profile as Profile, hospital: r.hospital as Hospital, r };
}

export async function requireRole(roles: Role[]) {
  const s = await getSession();
  if (!roles.includes(s.profile.role)) redirect("/queue");
  return s;
}

export const canWork = (r: Role) => r !== "marketing";
export const roleLabel: Record<Role, string> = {
  admin: "Admin",
  supervisor: "Supervisor",
  agent: "Agent",
  front_desk: "Front desk",
  marketing: "Marketing",
};
