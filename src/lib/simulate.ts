import "server-only";
import { ref, logEvent } from "./db/repo";
import { createEnquiry } from "./intake";
import { receiveWhatsApp } from "./inbound";

const FIRST = ["Rohit", "Pooja", "Venkatesh", "Shabana", "Karthik", "Lavanya", "Abdul", "Revathi", "Manoj", "Geeta"];
const LAST = ["Sharma", "Reddy", "Shaik", "Rao", "Nair", "Varma", "Kulkarni", "Hussain"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const fakePhone = () => "+91 9" + String(Math.floor(100000000 + Math.random() * 899999999));

export const simulationAllowed = () => process.env.ALLOW_SIMULATION !== "false";

/** Behaves like a Meta Lead Ads webhook: picks a Meta campaign and creates a tagged enquiry. */
export async function simulateMetaLead() {
  const r = await ref();
  const camps = r.campaigns.filter((c) => c.source === "meta" && c.active !== false);
  const camp = camps.length ? pick(camps) : null;
  const leadgenId = "sim-lead-" + Date.now();
  const needs: Record<string, string[]> = {
    "Knee replacement": ["Knee pain for 6 months, wants to know about surgery", "Asking about knee replacement cost"],
    "Heart check-up": ["Wants the heart check-up package", "Father gets breathless on walking"],
  };
  const res = await createEnquiry({
    source: "meta", campaignId: camp?.id, name: `${pick(FIRST)} ${pick(LAST)}`, phone: fakePhone(),
    need: pick(needs[camp?.name ?? ""] ?? ["Wants a consultation"]), preferredTime: pick(["Morning", "Afternoon", "Evening"]),
    externalId: leadgenId, whatsappOptIn: true, capturedVia: "meta_lead_form", autoAck: true,
  });
  await logEvent("meta", "lead.received", "simulated", { leadgen_id: leadgenId, form: camp?.external_id, campaign: camp?.name });
  return res;
}

/** Behaves like an inbound WhatsApp message from a new number; the assistant replies. */
export async function simulateWhatsApp() {
  const r = await ref();
  const ctwa = r.campaigns.find((c) => c.source === "whatsapp");
  const text = pick([
    "Hi, I want to book an appointment with a gynaecologist this week.",
    "Is the heart check-up package available on Saturday?",
    "My mother has knee pain. Which doctor should we see?",
    "What are the OPD timings at Kukatpally?",
    "Where is your Banjara Hills hospital?",
  ]);
  const out = await receiveWhatsApp({ from: fakePhone(), name: `${pick(FIRST)} ${pick(LAST)}`, text, referralSourceId: ctwa?.external_id ?? null });
  await logEvent("whatsapp", "message.received", "simulated", { text });
  return { id: out.enquiryId };
}
