import "server-only";
import { sendWhatsApp, whatsappMode } from "./integrations/whatsapp";
import { fillTemplate, templateParams } from "./templates";
import { addMessage, appointmentsFor, C, ensureConversation, fmtIst, messagesFor, ref } from "./db/repo";
import { store } from "./db/store";

/**
 * Sends a WhatsApp message on an enquiry's conversation (creating it if needed) and records
 * it with its delivery state. Pass either a template key or free text.
 */
export async function sendOnEnquiry(enquiryId: string, opts: { templateKey?: string; text?: string; actorId?: string | null; byAi?: boolean }) {
  const e = await store().get(C.enquiries, enquiryId);
  if (!e) throw new Error("Enquiry not found");
  const r = await ref();
  const conv = await ensureConversation(e);
  const appt = (await appointmentsFor(enquiryId))[0];

  const vars = {
    name: String(e.name).split(" ")[0],
    hospital: r.hospital.name,
    doctor: r.name("doctors", appt?.doctor_id) ?? "our doctor",
    time: appt?.starts_at ? fmtIst(appt.starts_at) : "your chosen time",
    branch: r.name("branches", appt?.branch_id ?? e.branch_id) ?? "",
  };

  let text = opts.text ?? "";
  let template: { name: string; language: string; params: string[] } | null = null;
  if (opts.templateKey) {
    const t = r.templates.find((x) => x.key === opts.templateKey);
    if (!t) throw new Error("Template not found");
    text = fillTemplate(t.body, vars);
    if (t.wa_template_name) template = { name: t.wa_template_name, language: t.language ?? "en", params: templateParams(t.body, vars) };
  }
  if (!text.trim()) throw new Error("Message is empty");

  const lastIn = [...(await messagesFor(conv.id))].reverse().find((m) => m.direction === "inbound");
  const withinWindow = !!lastIn && Date.now() - Date.parse(lastIn.created_at) < 24 * 3600 * 1000;

  const result = await sendWhatsApp({ to: e.phone, text, template, withinWindow });
  await addMessage(conv, {
    direction: "outbound", body: text, template_name: opts.templateKey ?? null,
    state: result.ok ? result.state : "failed", wa_message_id: result.ok ? result.id : null, error: result.ok ? null : result.error,
    sent_by: opts.actorId ?? null, by_ai: !!opts.byAi,
  });
  return { ok: result.ok, error: result.ok ? null : result.error, mode: whatsappMode() };
}
