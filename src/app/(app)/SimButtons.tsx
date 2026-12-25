"use client";
import { ActionButton } from "@/components/ActionButton";
import { runSimulation } from "@/lib/actions";

export function SimButtons() {
  return (
    <div className="flex gap-2">
      <ActionButton className="btn btn-sm" action={() => runSimulation("whatsapp")}>+ WhatsApp message</ActionButton>
      <ActionButton className="btn btn-sm btn-primary" action={() => runSimulation("meta")}>Simulate Meta lead ↗</ActionButton>
    </div>
  );
}
