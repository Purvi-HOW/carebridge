import { NextResponse } from "next/server";
import { z } from "zod";
import { ref } from "@/lib/db/repo";
import { createEnquiry, logEvent } from "@/lib/intake";

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[0-9+ ]{10,16}$/, "Enter a 10-digit mobile number"),
  need: z.string().trim().max(200).optional().nullable(),
  department_id: z.string().max(64).optional().nullable(),
  preferred_time: z.enum(["Morning", "Afternoon", "Evening", ""]).optional(),
  whatsapp_opt_in: z.boolean().default(false),
  website: z.string().optional().nullable(), // honeypot
});

// Best-effort limit per IP per server instance. Put a WAF or Vercel firewall rule in front for real traffic.
const hits = new Map<string, number[]>();

export async function POST(req: Request, { params }: { params: { code: string } }) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= 8) return NextResponse.json({ error: "Too many requests. Please call the hospital." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form" }, { status: 400 });
  if (parsed.data.website) return NextResponse.json({ ok: true, ref: "CB-0000" }); // bot

  const r = await ref();
  const camp = r.campaigns.find((c) => c.qr_code === params.code);
  const deptOk = !parsed.data.department_id || r.departments.some((d) => d.id === parsed.data.department_id);
  if (!deptOk) return NextResponse.json({ error: "Choose a department." }, { status: 400 });
  if (!camp || camp.active === false) return NextResponse.json({ error: "This QR code is no longer active." }, { status: 404 });

  try {
    const { ref: refNo } = await createEnquiry({
      source: "qr",
      campaignId: camp.id,
      name: parsed.data.name,
      phone: parsed.data.phone,
      need: parsed.data.need,
      departmentId: parsed.data.department_id || null,
      preferredTime: parsed.data.preferred_time || null,
      whatsappOptIn: parsed.data.whatsapp_opt_in,
      privacyAccepted: true,
      capturedVia: "qr_form",
      autoAck: true,
    });
    await logEvent("qr", "form.submitted", "ok", { qr: params.code });
    return NextResponse.json({ ok: true, ref: refNo });
  } catch (err) {
    await logEvent("qr", "form.submitted", "failed", { qr: params.code }, String(err));
    return NextResponse.json({ error: "We couldn't save that. Please try again." }, { status: 500 });
  }
}
