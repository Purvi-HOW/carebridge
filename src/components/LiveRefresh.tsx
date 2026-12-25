"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps open screens current (a QR submit on a phone shows up on the laptop).
 * Polls one tiny "version" document every 8 s while the tab is visible and refreshes
 * the page only when something changed: about 1 Firestore read per poll.
 */
export function LiveRefresh({ every = 8000 }: { every?: number }) {
  const router = useRouter();
  const seen = useRef<number | null>(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) return;
        const { version } = await r.json();
        if (seen.current !== null && version !== seen.current && !stop) router.refresh();
        seen.current = version;
      } catch { /* offline: try again next tick */ }
    };
    tick();
    const t = setInterval(tick, every);
    const onVis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [router, every]);
  return null;
}
