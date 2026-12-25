import "server-only";
import { addMessage, C, ensureConversation, normalizePhone } from "./db/repo";
import { sortBy, store } from "./db/store";
import { createEnquiry } from "./intake";
import { runAssistant } from "./ai/assistant";

/**
 * Handles one inbound WhatsApp message (from the webhook, the simulator, or "reply as patient"):
 * continues the patient's conversation, or creates a new enquiry, then lets the assistant reply.
 */
export async function receiveWhatsApp(m: { from: string; name: string; text: string; waMessageId?: string | null; at?: string; referralSourceId?: string | null }) {
  const s = store();
  const last10 = normalizePhone(m.from);
  let conv = sortBy(await s.query(C.conversations, { where: [["phone_normalized", "==", last10]] }), "last_message_at", "desc")[0] ?? null;
  if (!conv) {
    const { id } = await createEnquiry({
      source: "whatsapp",
      campaignExternalId: m.referralSourceId ?? null, // click-to-WhatsApp ads send the ad's source_id
      name: m.name,
      phone: m.from.startsWith("+") ? m.from : "+" + m.from,
      need: m.text,
      whatsappOptIn: true, // the patient messaged first
      capturedVia: "whatsapp_inbound",
    });
    conv = await ensureConversation((await s.get(C.enquiries, id))!);
  }
  await addMessage(conv, { direction: "inbound", body: m.text.slice(0, 4000), state: "received", wa_message_id: m.waMessageId ?? null, created_at: m.at });
  await runAssistant(conv.id);
  return { conversationId: conv.id as string, enquiryId: conv.enquiry_id as string };
}
