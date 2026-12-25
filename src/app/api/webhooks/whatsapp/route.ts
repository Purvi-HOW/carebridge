import { NextResponse } from "next/server";
import { verifySignature } from "@/lib/integrations/whatsapp";
import { logEvent } from "@/lib/intake";
import { receiveWhatsApp } from "@/lib/inbound";
import { C } from "@/lib/db/repo";
import { store } from "@/lib/db/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30; // the assistant replies inside this request

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

const STATE: Record<string, string> = { sent: "sent", delivered: "delivered", read: "read", failed: "failed" };

/** Inbound messages continue or start a conversation (and get an assistant reply); status callbacks update ticks. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  const body = JSON.parse(raw || "{}");

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      try {
        for (const m of v.messages ?? []) {
          const from: string = m.from;
          const text: string = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? `[${m.type} message]`;
          const name: string = v.contacts?.find((c: any) => c.wa_id === from)?.profile?.name ?? "WhatsApp patient";
          await receiveWhatsApp({ from: "+" + from, name, text, waMessageId: m.id, at: new Date(Number(m.timestamp) * 1000).toISOString(), referralSourceId: m.referral?.source_id ?? null });
        }
        for (const st of v.statuses ?? []) {
          const state = STATE[st.status];
          if (!state) continue;
          const [msg] = await store().query(C.messages, { where: [["wa_message_id", "==", st.id]], limit: 1 });
          if (!msg) continue;
          await store().update(C.messages, msg.id, { state, error: st.errors?.[0] ? `${st.errors[0].code}: ${st.errors[0].title}` : null });
          if (state === "failed") {
            await store().update(C.conversations, msg.conversation_id, { has_failed: true });
            await logEvent("whatsapp", "message.status", "failed", st, st.errors?.[0]?.title ?? "failed");
          }
        }
      } catch (e) {
        await logEvent("whatsapp", "webhook", "failed", v, String(e));
      }
    }
  }
  return NextResponse.json({ ok: true });
}
