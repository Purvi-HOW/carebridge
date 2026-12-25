import type { Tone } from "@/lib/status";

const TONES: Record<Tone, string> = {
  ok: "bg-ok-bg text-ok",
  wait: "bg-wait-bg text-wait",
  bad: "bg-bad-bg text-bad",
  move: "bg-move-bg text-move",
  none: "bg-neutral-bg text-neutral",
  solid: "bg-ink text-paper",
};

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  return <span className={`inline-block whitespace-nowrap px-[7px] py-[3px] font-mono text-[11px] font-medium uppercase ${TONES[tone]}`}>{label}</span>;
}
