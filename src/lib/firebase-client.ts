"use client";
import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword, signOut } from "firebase/auth";

/** Browser-side Firebase, used only to sign in. The app itself talks to Firestore from the server. */
function auth() {
  const app = getApps()[0] ?? initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
  const a = getAuth(app);
  const emu = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR;
  if (emu && !(a as any)._cbEmu) { connectAuthEmulator(a, emu, { disableWarnings: true }); (a as any)._cbEmu = true; }
  return a;
}

/** Signs in, swaps the ID token for a server session cookie, then forgets the browser login. */
export async function signInStaff(email: string, password: string) {
  const a = auth();
  await setPersistence(a, inMemoryPersistence);
  const cred = await signInWithEmailAndPassword(a, email, password);
  const idToken = await cred.user.getIdToken();
  const res = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
  await signOut(a);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not sign in");
}
