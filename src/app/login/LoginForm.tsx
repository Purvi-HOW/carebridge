"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInStaff } from "@/lib/firebase-client";

const friendly = (e: unknown) => {
  const code = (e as any)?.code as string | undefined;
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") return "Email or password is wrong.";
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a minute and try again.";
  return e instanceof Error ? e.message : "Could not sign in.";
};

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const f = new FormData(e.currentTarget);
        try {
          await signInStaff(String(f.get("email")), String(f.get("password")));
          router.replace(next.startsWith("/") ? next : "/queue");
          router.refresh();
        } catch (error) {
          setErr(friendly(error));
          setBusy(false);
        }
      }}
    >
      <div><label className="label" htmlFor="email">01 / Email</label><input id="email" name="email" type="email" required autoComplete="username" className="input h-12" /></div>
      <div><label className="label" htmlFor="password">02 / Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className="input h-12" /></div>
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      <button className="btn btn-primary h-12 w-full justify-between" disabled={busy}>{busy ? "Signing in…" : "Sign in"}<span aria-hidden>→</span></button>
    </form>
  );
}
