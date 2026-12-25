import { NextResponse } from "next/server";
import { verifySignature } from "@/lib/integrations/whatsapp";
import { fetchLead, metaMode } from "@/lib/integrations/meta";
import { createEnquiry, logEvent } from "@/lib/intake";

export const dynamic = "force-dynamic";

/** Meta calls this once when you subscribe the webhook in the App Dashboard. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === process.env.META_VERIFY_TOKEN) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Page "leadgen" events: fetch each lead from the Graph API and create an enquiry. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  const body = JSON.parse(raw || "{}");

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "leadgen") continue;
      const v = change.value ?? {};
      try {
        if (metaMode() !== "live") {
          await logEvent("meta", "lead.received", "simulated", v, "META_MODE is not live: lead ignored");
          continue;
        }
        const lead = await fetchLead(String(v.leadgen_id));
        await createEnquiry({
          source: "meta",
          campaignExternalId: String(v.form_id ?? lead.formId ?? ""),
          name: lead.name,
          phone: lead.phone,
          need: lead.fields.what_do_you_need || lead.fields.message || null,
          externalId: lead.leadgenId,
          whatsappOptIn: /yes|true/i.test(lead.fields.whatsapp_opt_in ?? ""),
          capturedVia: "meta_lead_form",
          autoAck: true,
        });
        await logEvent("meta", "lead.received", "ok", { leadgen_id: v.leadgen_id, form_id: v.form_id });
      } catch (e) {
        await logEvent("meta", "lead.received", "failed", v, String(e));
      }
    }
  }
  // Always 200 quickly so Meta does not retry storms; failures are in integration_events.
  return NextResponse.json({ ok: true });
}
