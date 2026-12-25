"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type R = { ok: true; id?: string } | { ok: false; error: string };

/** A button that runs a server action, shows progress, and surfaces errors in place. */
export function ActionButton({
  action, children, className = "btn", confirm: confirmText, goTo,
}: {
  action: () => Promise<R>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  goTo?: (id?: string) => string;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          setErr(null);
          start(async () => {
            const r = await action();
            if (!r.ok) setErr(r.error);
            else if (goTo) router.push(goTo(r.id));
            else router.refresh();
          });
        }}
      >
        {pending ? "Working…" : children}
      </button>
      {err && <span role="alert" className="max-w-xs text-xs text-bad">{err}</span>}
    </span>
  );
}
