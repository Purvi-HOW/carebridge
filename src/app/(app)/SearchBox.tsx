"use client";
import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** Ctrl/⌘ K focuses search; Enter searches the queue by name, phone or reference. */
export function SearchBox() {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const params = useSearchParams();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form
      role="search"
      className="flex h-10 min-w-[200px] flex-1 items-center gap-2 border border-line bg-paper px-3 md:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        const q = ref.current?.value.trim();
        router.push(q ? `/queue?tab=all&q=${encodeURIComponent(q)}` : "/queue");
      }}
    >
      <label htmlFor="cb-search" className="sr-only">Search patients</label>
      <input id="cb-search" ref={ref} defaultValue={params.get("q") ?? ""} placeholder="Search name, phone or CB- reference" className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-subtle" />
      <kbd className="border border-line-strong px-1.5 font-mono text-[11px] text-subtle">CTRL K</kbd>
    </form>
  );
}
