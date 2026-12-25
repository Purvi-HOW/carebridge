import "server-only";
import { C, createAppointment, freeSlots, logActivity, logEvent, messagesFor, ref, updateEnquiry, appointmentsFor, fmtIst, bumpLive } from "../db/repo";
import { store, type Row } from "../db/store";
import { sendOnEnquiry } from "../messaging";
import { whatsappMode } from "../integrations/whatsapp";
import { isPreview } from "../preview/flag";

/**
 * WhatsApp patient assistant on Groq (OpenAI-compatible API).
 *
 * What it does: answers timings, locations, doctors and fees from the hospital's own
 * facts; takes appointment requests (staff confirm the slot); hands over to staff when
 * unsure, when asked, or when the patient is upset.
 * What it never does: medical advice. Possible emergencies are caught by a fixed check
 * BEFORE any AI call and get a fixed reply telling the patient to call 108.
 *
 * Privacy: only the patient's first name and the chat text are sent to Groq, never the phone number.
 */

type Intent = "answer" | "book" | "handover" | "emergency";
type Decision = { reply: string; intent: Intent; department: string };

const URGENT = /\b(chest pain|heart attack|can'?t breathe|cannot breathe|breathless|not breathing|unconscious|fainted|collapsed|heavy bleeding|bleeding heavily|stroke|paralys|seizure|fits|suicid|kill myself|accident|poison|overdose|severe pain|labou?r pain|water broke)\b/i;

export function assistantProvider(): "groq" | "demo" | "off" {
  if (process.env.AI_ASSISTANT === "off") return "off";
  if (process.env.GROQ_API_KEY) return "groq";
  return isPreview() || whatsappMode() === "simulate" ? "demo" : "off";
}

/** Runs after every inbound WhatsApp message. Never throws: failures are logged and staff take over. */
export async function runAssistant(conversationId: string) {
  try {
    const r = await ref();
    const provider = assistantProvider();
    if (provider === "off" || r.hospital.ai_enabled === false) return;
    const s = store();
    const conv = await s.get(C.conversations, conversationId);
    if (!conv || conv.ai_paused) return;
    const e = await s.get(C.enquiries, conv.enquiry_id);
    if (!e || !e.whatsapp_opt_in) return;
    const history = (await messagesFor(conv.id)).slice(-12);
    const last = [...history].reverse().find((m) => m.direction === "inbound");
    if (!last) return;

    let d: Decision;
    let model = "rule";
    if (URGENT.test(last.body)) {
      d = { intent: "emergency", department: "", reply: emergencyText(r) };
    } else if (provider === "groq") {
      const out = await askGroq(r, e, history, await slotHints(r, e));
      d = out.decision;
      model = out.model;
    } else {
      d = demoBrain(r, last.body);
      model = "demo";
    }
    if (!d.reply.trim()) d = { intent: "handover", department: "", reply: "Thank you. A member of our team will reply to you shortly." };

    await sendOnEnquiry(e.id, { text: d.reply.slice(0, 700), byAi: true });
    await act(r, e, conv, d);
    await logEvent("ai", "assistant.reply", model === "demo" ? "simulated" : "ok", { model, intent: d.intent });
  } catch (err) {
    // Staff still see the message in the inbox as unread; nothing is lost.
    await logEvent("ai", "assistant.reply", "failed", { conversation: conversationId }, String(err)).catch(() => {});
  }
}

async function act(r: Awaited<ReturnType<typeof ref>>, e: Row, conv: Row, d: Decision) {
  const s = store();
  const dept = r.departments.find((x) => x.name.toLowerCase() === d.department.toLowerCase());
  if (dept && !e.department_id) await updateEnquiry(e.id, { department_id: dept.id }, null);

  if (d.intent === "book") {
    const open = (await appointmentsFor(e.id)).find((a) => ["requested", "pending", "booked", "rescheduled"].includes(a.status));
    if (!open) {
      const deptId = dept?.id ?? e.department_id;
      const doc = r.doctors.find((x) => x.department_id === deptId && x.branch_id === e.branch_id) ?? r.doctors.find((x) => x.department_id === deptId);
      await createAppointment(e.id, doc?.id ?? null, "Requested on WhatsApp through the assistant", null);
    }
  }
  if (d.intent === "handover" || d.intent === "emergency") {
    await s.update(C.conversations, conv.id, { ai_paused: true });
    await logActivity({ enquiry_id: e.id, enquiry_name: e.name, type: "message",
      note: d.intent === "emergency" ? "Possible emergency: assistant told the patient to call 108 and paused" : "Assistant handed the chat to staff" });
    if (d.intent === "emergency") await updateEnquiry(e.id, { next_followup_at: new Date().toISOString(), contact: e.contact === "closed" ? "follow_up" : e.contact }, null);
    await bumpLive();
  }
}

function emergencyText(r: Awaited<ReturnType<typeof ref>>) {
  return `This may be an emergency. Please call 108 now or go to the nearest emergency department. Our emergency team is also available 24 hours at ${r.hospital.phone ?? "the hospital"}. A staff member will contact you as well.`;
}

async function slotHints(r: Awaited<ReturnType<typeof ref>>, e: Row) {
  const docs = r.doctors.filter((d) => !e.department_id || d.department_id === e.department_id);
  const free = (await freeSlots(docs.map((d) => d.id), 3)).slice(0, 400);
  const out: Record<string, string[]> = {};
  for (const sl of free) {
    const name = r.name("doctors", sl.doctorId)!;
    if ((out[name] ??= []).length < 2) out[name].push(fmtIst(sl.startsAt));
  }
  return out;
}

function facts(r: Awaited<ReturnType<typeof ref>>, slots: Record<string, string[]>) {
  return {
    hospital: r.hospital.name,
    phone: r.hospital.phone ?? null,
    opd_hours: r.hospital.opd_hours ?? "Monday to Saturday, 10 am to 5 pm",
    branches: r.branches.map((b) => ({ name: b.name, address: b.address })),
    departments: r.departments.map((d) => d.name),
    doctors: r.doctors.map((d) => ({ name: d.name, department: r.name("departments", d.department_id), branch: r.name("branches", d.branch_id), fee_inr: d.fee_inr })),
    next_free_times: slots,
  };
}

const SYSTEM = (f: object, firstName: string) => `You are the WhatsApp front-desk assistant for a hospital in India. The patient's first name is ${firstName}.
You help with: OPD timings, branch locations, which department or doctor to see for a stated need, consultation fees, and appointment requests.

Rules:
1. Never give medical advice: no diagnosis, no medicines or doses, no saying whether symptoms are serious or not. For health questions, say a doctor needs to assess it and offer an appointment.
2. If anything suggests an emergency, tell them to call 108 or go to the nearest emergency department now, and set intent "emergency".
3. Use only the HOSPITAL FACTS below. Never invent doctors, prices, timings or services. If the answer is not in the facts, say a team member will confirm and set intent "handover".
4. You cannot confirm a booking. When they want an appointment, say you have asked the team to book it and they will call to confirm; you may mention up to two free times from next_free_times. Set intent "book" and the department.
5. If they ask for a person, are upset, or complain, set intent "handover".
6. Reply in the patient's language and script (English, Hindi, Telugu, or a mix). Warm, plain and short: at most 3 short sentences. No markdown.
7. Never ask for or repeat phone numbers, ID, Aadhaar or insurance numbers.

"department" must be one of the department names in the facts, or "".

HOSPITAL FACTS:
${JSON.stringify(f)}`;

const SCHEMA = {
  name: "assistant_turn",
  strict: true,
  schema: {
    type: "object",
    properties: {
      reply: { type: "string" },
      intent: { type: "string", enum: ["answer", "book", "handover", "emergency"] },
      department: { type: "string" },
    },
    required: ["reply", "intent", "department"],
    additionalProperties: false,
  },
};

async function askGroq(r: Awaited<ReturnType<typeof ref>>, e: Row, history: Row[], slots: Record<string, string[]>) {
  const messages = [
    { role: "system", content: SYSTEM(facts(r, slots), String(e.name).split(" ")[0]) },
    ...history.map((m) => ({ role: m.direction === "inbound" ? "user" : "assistant", content: String(m.body).slice(0, 1000) })),
  ];
  const models = [process.env.GROQ_MODEL || "openai/gpt-oss-120b", process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b"];
  let lastErr = "";
  for (const model of models) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12_000);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: ctl.signal,
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, temperature: 0.3, max_completion_tokens: 800, reasoning_effort: "low", response_format: { type: "json_schema", json_schema: SCHEMA } }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = `${model}: ${json?.error?.message ?? res.status}`;
        if (res.status === 429 || res.status >= 500) continue; // free-plan limit or outage: try the smaller model
        throw new Error(lastErr);
      }
      const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}");
      const intent: Intent = ["answer", "book", "handover", "emergency"].includes(parsed.intent) ? parsed.intent : "handover";
      return { model, decision: { reply: String(parsed.reply ?? ""), intent, department: String(parsed.department ?? "") } };
    } catch (err) {
      lastErr = String(err);
      if ((err as any)?.name !== "AbortError" && !String(err).includes("429")) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`Groq unavailable: ${lastErr}`);
}

/** Used when no GROQ_API_KEY is set, so demos still show the assistant. Simple keyword rules. */
function demoBrain(r: Awaited<ReturnType<typeof ref>>, text: string): Decision {
  const t = text.toLowerCase();
  const dept = r.departments.find((d) => {
    const n = d.name.toLowerCase();
    return t.includes(n.slice(0, 5)) || (n.startsWith("ortho") && /knee|joint|bone|back pain/.test(t)) || (n.startsWith("cardio") && /heart|bp|blood pressure/.test(t)) || (n.startsWith("gyn") && /pregnan|pcod|period|mammo|gynae/.test(t));
  });
  if (/human|person|call me|staff|complain|angry|bad service/.test(t))
    return { intent: "handover", department: "", reply: "Sure. I've asked a member of our team to reply to you here shortly." };
  if (/book|appointment|visit|consult|available|slot|doctor/.test(t))
    return { intent: "book", department: dept?.name ?? "", reply: `Thank you. I've asked our team to book ${dept ? `a ${dept.name} appointment` : "an appointment"} for you. They will call to confirm a time that suits you.` };
  if (/timing|time|open|hours|when/.test(t))
    return { intent: "answer", department: dept?.name ?? "", reply: `Our OPD is open ${String(r.hospital.opd_hours ?? "Monday to Saturday, 10 am to 5 pm").replace(/\.$/, "")}. Would you like me to ask the team to book a visit?` };
  if (/where|address|location|direction/.test(t))
    return { intent: "answer", department: "", reply: `We are at ${r.branches.map((b) => `${b.name} (${b.address})`).join(" and ")}. Would you like to book a visit?` };
  if (/fee|cost|price|charge/.test(t))
    return { intent: "handover", department: dept?.name ?? "", reply: "Consultation fees start at ₹600 and depend on the doctor. A team member will confirm the exact fee for you." };
  return { intent: "handover", department: dept?.name ?? "", reply: "Thank you for your message. A member of our team will reply to you shortly." };
}
