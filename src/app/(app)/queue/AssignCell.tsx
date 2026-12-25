"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { assignEnquiry, assignToMe } from "@/lib/actions";

export function AssignCell({ id, canAssign, canTake, agents }: { id: string; canAssign: boolean; canTake: boolean; agents: { id: string; full_name: string }[] }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  if (canAssign)
    return (
      <select
        aria-label="Assign to"
        disabled={pending}
        defaultValue=""
        className="h-8 border border-dashed border-line-strong bg-transparent px-1 text-[13px]"
        onChange={(e) => start(async () => { await assignEnquiry(id, e.target.value || null); router.refresh(); })}
      >
        <option value="">Unassigned</option>
        {agents.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
      </select>
    );
  if (canTake)
    return (
      <button className="text-[13px] font-semibold underline-offset-4 hover:underline" disabled={pending}
        onClick={() => start(async () => { await assignToMe(id); router.refresh(); })}>
        {pending ? "…" : "Take it →"}
      </button>
    );
  return <span className="font-mono text-xs text-subtle">—</span>;
}
