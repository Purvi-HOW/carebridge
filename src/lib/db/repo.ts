import "server-only";
import { nowIso, sortBy, store, uid, type Row } from "./store";
import { isPreview } from "../preview/flag";
import { seedDemo, seedProfiles, STAFF } from "./seed";
import type { Appt, Hospital, Profile, Source } from "../types";

/* ───────────────────────── Collections ─────────────────────────
 * One Firebase project = one hospital. Keeping each hospital's patient data in its
 * own project is the simplest strong isolation, and the free plan is per project.
 */
export { C, BUSINESS, REFERENCE } from "./collections";
import { C } from "./collections";

/* ───────────────────────── Reference data (cached) ─────────────────────────
 * Small, rarely-changing lists. Cached for 30 s per server instance to keep Firestore
 * reads low on the free plan (50,000 reads a day).
 */
export type Ref = {
  hospital: Hospital & Row;
  branches: Row[]; departments: Row[]; doctors: Row[]; profiles: (Profile & Row)[]; campaigns: Row[];
  reasons: Row[]; rules: Row[]; templates: Row[];
  name: (col: "branches" | "departments" | "doctors" | "profiles" | "campaigns", id: string | null | undefined) => string | null;
};
const g = globalThis as any;
export function invalidateRef() { g.__cbRef = null; }

/** Preview mode: fill the in-memory store with the demo hospital on first use. */
export async function previewReady() {
  if (!isPreview()) return;
  if (g.__cbPreviewSeeded) return g.__cbPreviewSeeded;
  g.__cbPreviewSeeded = (async () => {
    await seedProfiles(store(), Object.fromEntries(STAFF.map(([email]) => [email, "u-" + email.split("@")[0]])));
    await seedDemo(store());
  })();
  await g.__cbPreviewSeeded;
}

export async function ref(): Promise<Ref> {
  const hit = g.__cbRef as { at: number; v: Ref } | null;
  if (hit && Date.now() - hit.at < 30_000) return hit.v;
  await previewReady();
  const s = store();
  const [hospital, branches, departments, doctors, profiles, campaigns, reasons, rules, templates] = await Promise.all([
    s.get(C.hospital, "main"), s.query(C.branches), s.query(C.departments), s.query(C.doctors), s.query(C.profiles),
    s.query(C.campaigns), s.query(C.reasons), s.query(C.rules), s.query(C.templates),
  ]);
  const lists: Record<string, Row[]> = { branches, departments, doctors, profiles, campaigns };
  const v: Ref = {
    hospital: (hospital ?? { id: "main", name: "Hospital not set up", logo_url: null, timezone: "Asia/Kolkata", sla_minutes: 15, conversion_rule: "attended", ai_enabled: true }) as any,
    branches: sortBy(branches, "name"), departments: sortBy(departments, "name"), doctors: sortBy(doctors, "name"),
    profiles: sortBy(profiles, "full_name") as any, campaigns: sortBy(campaigns, "created_at"),
    reasons: sortBy(reasons, "label"), rules: sortBy(rules, "priority"), templates,
    name: (col, id) => (id ? lists[col].find((x) => x.id === id)?.[col === "profiles" ? "full_name" : "name"] ?? null : null),
  };
  g.__cbRef = { at: Date.now(), v };
  return v;
}

/* ───────────────────────── Live refresh ─────────────────────────
 * Every write bumps one tiny document; open screens poll it (1 read) and refresh only when it changes.
 */
export async function bumpLive() {
  await store().set(C.live, "state", { version: Date.now(), at: nowIso() });
}
export async function liveVersion() {
  return ((await store().get(C.live, "state"))?.version as number) ?? 0;
}

/* ───────────────────────── Audit trail ───────────────────────── */
export async function logActivity(a: { enquiry_id: string; enquiry_name: string; actor_id?: string | null; type: string; note: string; outcome?: string | null; meta?: Row; created_at?: string }) {
  const r = await ref();
  const row = {
    id: uid(), actor_id: a.actor_id ?? null, actor_name: a.actor_id ? r.name("profiles", a.actor_id) : null,
    outcome: a.outcome ?? null, meta: a.meta ?? {}, created_at: a.created_at ?? nowIso(),
    enquiry_id: a.enquiry_id, enquiry_name: a.enquiry_name, type: a.type, note: a.note,
  };
  await store().set(C.activities, row.id, row);
}

export async function logEvent(provider: "meta" | "whatsapp" | "qr" | "his" | "system" | "ai", kind: string, status: "ok" | "failed" | "simulated", payload: unknown = {}, error: string | null = null) {
  const id = uid();
  await store().set(C.events, id, { id, provider, kind, status, payload: JSON.parse(JSON.stringify(payload ?? {})), error, created_at: nowIso() });
}

/* ───────────────────────── Enquiries ───────────────────────── */
export const normalizePhone = (p: string) => String(p ?? "").replace(/\D/g, "").slice(-10);
const OPEN = (e: Row) => e.contact !== "closed";

/** Open (not closed) enquiries: the working set for the queue, routing and counts. */
export async function openEnquiries() {
  return store().query(C.enquiries, { where: [["contact", "!=", "closed"]] });
}

/** Agent on the matching team with the fewest open, non-junk enquiries (same rule as before). */
async function pickOwner(departmentId: string | null, branchId: string | null) {
  const r = await ref();
  const rule = sortBy(
    r.rules.filter((x) => x.active !== false && (!x.department_id || x.department_id === departmentId) && (!x.branch_id || x.branch_id === branchId)),
    "priority"
  )[0];
  const team = rule?.team ?? null;
  const agents = r.profiles.filter((p) => p.role === "agent" && p.active !== false &&
    (team ? p.team === team : !departmentId || !(p.department_ids?.length) || p.department_ids.includes(departmentId)));
  if (!agents.length) return null;
  const open = (await openEnquiries()).filter((e) => !["junk", "not_qualified"].includes(e.qualification));
  const load = (id: string) => open.filter((e) => e.owner_id === id).length;
  return [...agents].sort((a, b) => load(a.id) - load(b.id) || String(a.last_assigned_at ?? "").localeCompare(String(b.last_assigned_at ?? "")))[0].id as string;
}

export type IntakeInput = {
  source: Source; name: string; phone: string;
  campaignId?: string | null; campaignExternalId?: string | null;
  departmentId?: string | null; branchId?: string | null;
  need?: string | null; preferredTime?: string | null; externalId?: string | null;
  whatsappOptIn?: boolean; privacyAccepted?: boolean; capturedVia?: string;
};

/** Creates an enquiry from any channel: duplicate check, routing, reference number, audit. */
export async function insertEnquiry(input: IntakeInput) {
  const s = store();
  const r = await ref();
  const campaign = input.campaignId ? r.campaigns.find((c) => c.id === input.campaignId)
    : input.campaignExternalId ? r.campaigns.find((c) => c.external_id === input.campaignExternalId) : null;

  if (input.externalId) {
    const dup = await s.query(C.enquiries, { where: [["external_id", "==", input.externalId]], limit: 1 });
    if (dup[0]) return { id: dup[0].id as string, ref: dup[0].ref as string, duplicateDelivery: true };
  }
  const phone_normalized = normalizePhone(input.phone);
  const same = phone_normalized ? await s.query(C.enquiries, { where: [["phone_normalized", "==", phone_normalized]], limit: 1 }) : [];
  const department_id = input.departmentId ?? campaign?.department_id ?? null;
  const branch_id = input.branchId ?? campaign?.branch_id ?? null;
  const owner_id = await pickOwner(department_id, branch_id);
  const seq = await s.nextSeq("enquiry", 1001);
  const now = nowIso();
  const e = {
    id: uid(), ref: `CB-${seq}`,
    name: input.name.trim().slice(0, 120), phone: input.phone.trim().slice(0, 30), phone_normalized,
    source: input.source, campaign_id: campaign?.id ?? null, department_id, branch_id, owner_id,
    need: input.need?.slice(0, 500) ?? null, preferred_time: input.preferredTime ?? null, external_id: input.externalId ?? null,
    qualification: "new", contact: "not_contacted", appointment: null, conversion: "not_set", reason_code: null,
    next_followup_at: null, first_contacted_at: null, is_duplicate: same.length > 0,
    whatsapp_opt_in: !!input.whatsappOptIn, privacy_accepted: input.privacyAccepted ?? true, captured_via: input.capturedVia ?? input.source,
    created_at: now, updated_at: now,
  };
  await s.set(C.enquiries, e.id, e);
  await logActivity({ enquiry_id: e.id, enquiry_name: e.name, type: "created", note: `Enquiry created from ${input.source.replace("_", "-")}`, meta: { duplicate: e.is_duplicate }, created_at: now });
  if (owner_id) {
    await logActivity({ enquiry_id: e.id, enquiry_name: e.name, type: "assigned", note: `Routed to ${r.name("profiles", owner_id)}`, created_at: now });
    await s.update(C.profiles, owner_id, { last_assigned_at: now });
  }
  await bumpLive();
  return { id: e.id, ref: e.ref, duplicateDelivery: false };
}

const label = (f: string) => f[0].toUpperCase() + f.slice(1);

/** Updates an enquiry and records what changed (what the database triggers used to do). */
export async function updateEnquiry(id: string, patch: Row, actorId: string | null) {
  const s = store();
  const before = await s.get(C.enquiries, id);
  if (!before) throw new Error("Enquiry not found");
  const next: Row = { ...patch, updated_at: nowIso() };
  if (before.contact === "not_contacted" && patch.contact && patch.contact !== "not_contacted" && !before.first_contacted_at) next.first_contacted_at = nowIso();
  await s.update(C.enquiries, id, next);
  const after: Row = { ...before, ...next };
  for (const f of ["qualification", "contact", "conversion"])
    if (patch[f] !== undefined && before[f] !== after[f])
      await logActivity({ enquiry_id: id, enquiry_name: before.name, actor_id: actorId, type: "status", note: `${label(f)} → ${String(after[f]).replace("_", " ")}` });
  if (patch.owner_id !== undefined && before.owner_id !== after.owner_id) {
    const r = await ref();
    await logActivity({ enquiry_id: id, enquiry_name: before.name, actor_id: actorId, type: "assigned", note: after.owner_id ? `Assigned to ${r.name("profiles", after.owner_id)}` : "Unassigned" });
    const conv = await conversationFor(id);
    if (conv) await s.update(C.conversations, conv.id, { assigned_to: after.owner_id });
  }
  await bumpLive();
  return after;
}

/* ───────────────────────── Appointments & slots ─────────────────────────
 * Sample schedule until the hospital's HIS is connected: every doctor, 10:00–17:00 IST, 30-minute slots.
 * Booking creates a lock document `${doctor}_${time}`; a second booking of the same slot fails.
 */
const IST = 330 * 60_000;
export function istDate(offsetDays = 0) {
  const d = new Date(Date.now() + IST);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d; // midnight IST expressed as a UTC date shifted by +5:30
}
export function slotTimes(days = 7, fromNow = true) {
  const out: string[] = [];
  for (let d = 0; d < days; d++) {
    if (istDate(d).getUTCDay() === 0) continue; // OPD closed on Sundays in the sample schedule
    const base = istDate(d).getTime() - IST;
    for (let k = 0; k < 14; k++) out.push(new Date(base + (600 + k * 30) * 60_000).toISOString());
  }
  return fromNow ? out.filter((t) => t > nowIso()) : out;
}
const lockId = (doctorId: string, startsAt: string) => `${doctorId}_${startsAt.replace(/[^0-9]/g, "")}`;
export const slotId = (doctorId: string, startsAt: string) => `${doctorId}|${startsAt}`;
const BOOKED = ["booked", "attended", "no_show"];

export async function freeSlots(doctorIds: string[], days = 7) {
  if (!doctorIds.length) return [];
  const times = slotTimes(days);
  const locks = await store().query(C.slotLocks, { where: [["starts_at", ">=", times[0] ?? nowIso()]], orderBy: ["starts_at", "asc"] });
  const taken = new Set(locks.map((l) => l.id));
  const out: { id: string; doctorId: string; startsAt: string }[] = [];
  for (const doctorId of doctorIds) for (const t of times) if (!taken.has(lockId(doctorId, t))) out.push({ id: slotId(doctorId, t), doctorId, startsAt: t });
  return out;
}

export async function appointmentsFor(enquiryId: string) {
  return sortBy(await store().query(C.appointments, { where: [["enquiry_id", "==", enquiryId]] }), "created_at", "desc");
}

async function syncEnquiryFromAppointment(appt: Row, actorId: string | null) {
  const r = await ref();
  const patch: Row = { appointment: appt.status };
  if (appt.status === "attended" || (appt.status === "booked" && r.hospital.conversion_rule === "booked")) patch.conversion = "converted";
  const s = store();
  await s.update(C.enquiries, appt.enquiry_id, { ...patch, updated_at: nowIso() });
  await logActivity({ enquiry_id: appt.enquiry_id, enquiry_name: appt.enquiry_name, actor_id: actorId, type: "appointment",
    note: `Appointment ${String(appt.status).replace("_", "-")}${appt.starts_at && appt.status === "booked" ? ` for ${fmtIst(appt.starts_at)}` : ""}` });
  await bumpLive();
}

export async function createAppointment(enquiryId: string, doctorId: string | null, notes: string | null, actorId: string | null) {
  const s = store();
  const e = await s.get(C.enquiries, enquiryId);
  if (!e) throw new Error("Enquiry not found");
  const r = await ref();
  const doc = doctorId ? r.doctors.find((d) => d.id === doctorId) : null;
  const now = nowIso();
  const a = {
    id: uid(), enquiry_id: enquiryId, enquiry_name: e.name, enquiry_ref: e.ref,
    doctor_id: doc?.id ?? null, branch_id: doc?.branch_id ?? e.branch_id ?? null, department_id: doc?.department_id ?? e.department_id ?? null,
    starts_at: null, status: "requested", notes: notes || null, created_by: actorId, created_at: now, updated_at: now,
  };
  await s.set(C.appointments, a.id, a);
  await syncEnquiryFromAppointment(a, actorId);
  return a;
}

export async function bookAppointment(appointmentId: string, slot: string, actorId: string | null) {
  const [doctorId, startsAt] = slot.split("|");
  if (!doctorId || !startsAt || Number.isNaN(Date.parse(startsAt))) throw new Error("Invalid slot");
  const s = store();
  const a = await s.get(C.appointments, appointmentId);
  if (!a) throw new Error("Appointment not found");
  try {
    await s.create(C.slotLocks, lockId(doctorId, startsAt), { appointment_id: appointmentId, doctor_id: doctorId, starts_at: startsAt });
  } catch (e) {
    if (String(e).includes("ALREADY_EXISTS")) throw new Error("SLOT_TAKEN");
    throw e;
  }
  if (a.starts_at && a.doctor_id) await s.delete(C.slotLocks, lockId(a.doctor_id, a.starts_at)); // rebooking frees the old slot
  const r = await ref();
  const doc = r.doctors.find((d) => d.id === doctorId);
  const patch = { doctor_id: doctorId, branch_id: doc?.branch_id ?? a.branch_id, starts_at: startsAt, status: "booked", updated_at: nowIso() };
  await s.update(C.appointments, appointmentId, patch);
  const after: Row = { ...a, ...patch };
  await syncEnquiryFromAppointment(after, actorId);
  return after;
}

export async function changeAppointmentStatus(appointmentId: string, status: Appt, actorId: string | null) {
  const s = store();
  const a = await s.get(C.appointments, appointmentId);
  if (!a) throw new Error("Appointment not found");
  const patch: Row = { status, updated_at: nowIso() };
  if ((status === "cancelled" || status === "rescheduled") && a.starts_at && a.doctor_id) {
    await s.delete(C.slotLocks, lockId(a.doctor_id, a.starts_at));
    patch.starts_at = null;
  }
  await s.update(C.appointments, appointmentId, patch);
  const after: Row = { ...a, ...patch };
  await syncEnquiryFromAppointment(after, actorId);
  return after;
}

/* ───────────────────────── Conversations ───────────────────────── */
export async function conversationFor(enquiryId: string) {
  return (await store().query(C.conversations, { where: [["enquiry_id", "==", enquiryId]], limit: 1 }))[0] ?? null;
}

export async function ensureConversation(e: Row) {
  const existing = await conversationFor(e.id);
  if (existing) return existing;
  const c = {
    id: uid(), enquiry_id: e.id, enquiry_name: e.name, enquiry_ref: e.ref, enquiry_phone: e.phone, phone_normalized: e.phone_normalized,
    assigned_to: e.owner_id ?? null, unread: 0, last_message_at: nowIso(), last_body: "", last_direction: null, has_failed: false, ai_paused: false,
  };
  await store().set(C.conversations, c.id, c);
  return c;
}

export async function messagesFor(conversationId: string) {
  return sortBy(await store().query(C.messages, { where: [["conversation_id", "==", conversationId]] }), "created_at");
}

/** Saves a message and keeps the conversation's summary (last message, unread, failed flag) current. */
export async function addMessage(conv: Row, m: { direction: "inbound" | "outbound"; body: string; state: string; error?: string | null; template_name?: string | null; wa_message_id?: string | null; sent_by?: string | null; by_ai?: boolean; created_at?: string }) {
  const s = store();
  if (m.wa_message_id) {
    const dup = await s.query(C.messages, { where: [["wa_message_id", "==", m.wa_message_id]], limit: 1 });
    if (dup[0]) return dup[0];
  }
  const row = { id: uid(), conversation_id: conv.id, error: null, template_name: null, wa_message_id: null, sent_by: null, by_ai: false, ...m, created_at: m.created_at ?? nowIso() };
  await s.set(C.messages, row.id, row);
  await s.update(C.conversations, conv.id, {
    last_message_at: row.created_at, last_body: row.body.slice(0, 160), last_direction: row.direction,
    unread: m.direction === "inbound" ? (conv.unread ?? 0) + 1 : 0,
    ...(row.state === "failed" ? { has_failed: true } : {}),
  });
  await bumpLive();
  return row;
}

/* ───────────────────────── Insights ───────────────────────── */
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export async function insights(from: string, to: string, branch?: string | null, dept?: string | null) {
  const r = await ref();
  const rows = await store().query(C.enquiries, { where: [["created_at", ">=", from], ["created_at", "<", to]], orderBy: ["created_at", "asc"] });
  const e = rows
    .filter((x) => (!branch || x.branch_id === branch) && (!dept || x.department_id === dept))
    .map((x): Row => ({
      ...x,
      booked: BOOKED.includes(x.appointment),
      attended: x.appointment === "attended",
      resp: x.first_contacted_at ? (Date.parse(x.first_contacted_at) - Date.parse(x.created_at)) / 60000 : null,
    }));
  const overdue = (x: Row) => x.next_followup_at && Date.parse(x.next_followup_at) < Date.now() && OPEN(x);
  const resps = e.map((x) => x.resp).filter((x): x is number => x != null);
  const camps = r.campaigns.map((c) => {
    const l = e.filter((x) => x.campaign_id === c.id);
    const attended = l.filter((x) => x.attended).length;
    return { id: c.id, name: c.name, source: c.source, spend_inr: Number(c.spend_inr ?? 0), leads: l.length, valid: l.filter((x) => x.qualification === "valid").length, booked: l.filter((x) => x.booked).length, attended, cost_per_visit: attended && c.spend_inr > 0 ? Math.round(c.spend_inr / attended) : null };
  }).filter((c) => c.leads > 0);
  const bySrc = new Map<string, { source: string; enquiries: number; attended: number }>();
  for (const x of e) { const s = bySrc.get(x.source) ?? { source: x.source, enquiries: 0, attended: 0 }; s.enquiries++; if (x.attended) s.attended++; bySrc.set(x.source, s); }
  const junk = new Map<string, number>();
  for (const x of e.filter((x) => x.qualification === "junk" || x.qualification === "not_qualified")) junk.set(x.reason_code ?? "No reason", (junk.get(x.reason_code ?? "No reason") ?? 0) + 1);
  const sla = r.hospital.sla_minutes ?? 15;
  return {
    totals: {
      enquiries: e.length, valid: e.filter((x) => x.qualification === "valid").length, booked: e.filter((x) => x.booked).length, attended: e.filter((x) => x.attended).length,
      junk: e.filter((x) => x.qualification === "junk").length, overdue: e.filter(overdue).length, spend: camps.reduce((s, c) => s + c.spend_inr, 0),
    },
    response: { median_min: median(resps), within_sla_pct: resps.length ? Math.round((100 * resps.filter((x) => x <= sla).length) / resps.length) : null, sla_minutes: sla },
    sources: Array.from(bySrc.values()).sort((a, b) => b.enquiries - a.enquiries),
    campaigns: camps.sort((a, b) => b.leads - a.leads),
    agents: r.profiles.filter((p) => p.role === "agent").map((p) => {
      const l = e.filter((x) => x.owner_id === p.id);
      const m = median(l.map((x) => x.resp).filter((x): x is number => x != null));
      return { id: p.id, full_name: p.full_name, enquiries: l.length, booked: l.filter((x) => x.booked).length, median_response_min: m == null ? null : Math.round(m * 10) / 10, overdue: l.filter(overdue).length };
    }).sort((a, b) => b.booked - a.booked),
    junk_reasons: Array.from(junk.entries()).map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n),
  };
}

export const fmtIst = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
