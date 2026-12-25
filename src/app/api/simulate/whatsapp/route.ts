import { NextResponse } from "next/server";
import { currentUid } from "@/lib/auth";
import { simulateWhatsApp, simulationAllowed } from "@/lib/simulate";

export async function POST() {
  if (!(await currentUid())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!simulationAllowed()) return NextResponse.json({ error: "Simulation is off" }, { status: 403 });
  return NextResponse.json(await simulateWhatsApp());
}
