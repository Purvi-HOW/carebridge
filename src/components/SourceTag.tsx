import { SOURCE } from "@/lib/status";
import type { Source } from "@/lib/types";

export function SourceTag({ source, label }: { source: Source; label?: string | null }) {
  const [code, name] = SOURCE[source];
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px]">
      <span className="border border-ink px-[5px] py-px font-mono text-[11px] font-medium">{code}</span>
      <span className="truncate">{label || name}</span>
    </span>
  );
}
