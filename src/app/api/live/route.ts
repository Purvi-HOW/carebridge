import { NextResponse } from "next/server";
import { currentUid } from "@/lib/auth";
import { liveVersion, previewReady } from "@/lib/db/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await currentUid())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  await previewReady();
  return NextResponse.json({ version: await liveVersion() });
}
