"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isPreview, PREVIEW_COOKIE } from "./preview/flag";
import { currentUid, SESSION_COOKIE } from "./auth";
import { sendOnEnquiry } from "./messaging";
import { simulateMetaLead, simulateWhatsApp, simulationAllowed } from "./simulate";
import { receiveWhatsApp } from "./inbound";
import { runAssistant } from "./ai/assistant";
import {
  bookAppointment, bumpLive, C, changeAppointmentStatus, createAppointment, invalidateRef, logActivity, ref, updateEnquiry,
} from "./db/repo";
import { store, uid as newId, nowIso } from "./db/store";
import { seedDemo } from "./db/seed";
import type { Appt, Contact, Conv, Qual, Role } from "./types";

type Result = { ok: true; id?: string } | { ok: false; error: string };

async function me() {
  const uid = await currentUid();
  if (!uid) throw new Error("Not signed in");
  const p = (await ref()).profiles.find((x) => x.id === uid && x.active !== false);
  if (!p) throw new Error("No staff profile");
  return { user: p as { id: string; role: Role; full_name: string } };
}
const WORKERS: Role[] = ["admin", "supervisor", "agent", "front_desk"];
async function worker() {
  const m = await me();
  if (!WORKERS.includes(m.user.role)) throw new Error("Your role can't change enquiries");
  return m;
}

/** Agents work their own and unassigned enquiries; supervisors, admins and the front desk can work any. */
async function guard(user: { id: string; role: Role }, enquiryId: string) {
  if (user.role !== "agent") return;
  const e = await store().get(C.enquiries, enquiryId);
  if (e?.owner_id && e.owner_id !== user.id) throw new Error(`This enquiry belongs to ${(await ref()).name("profiles", e.owner_id) ?? "another agent"}`);
}

function done(paths: string[] = []): Result {
  ["/queue", "/insights", "/appointments", "/inbox", ...paths].forEach((p) => revalidatePath(p));
  return { ok: true };
}
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : String(e) });

export async function signOut() {
  if (isPreview()) cookies().delete(PREVIEW_COOKIE);
  else {
    const uid = await currentUid();
    cookies().delete(SESSION_COOKIE);
    if (uid) {
      const { adminAuth } = await import("./db/firestore");
      await adminAuth().revokeRefreshTokens(uid).catch(() => {});
    }
  }
  redirect("/login");
}

/** Preview mode only: "sign in" as any demo staff member without a password. */
export async function previewSignIn(userId: string) {
  if (!isPreview()) throw new Error("Not in preview mode");
  cookies().set(PREVIEW_COOKIE, userId, { path: "/", httpOnly: true, sameSite: "lax" });
  redirect("/queue");
}

export async function assignEnquiry(id: string, ownerId: string | null): Promise<Result> {
  try {
    const { user } = await me();
    if (!["admin", "supervisor"].includes(user.role)) return { ok: false, error: "Only a supervisor or admin can assign" };
    await updateEnquiry(id, { owner_id: ownerId }, user.id);
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function assignToMe(id: string): Promise<Result> {
  try {
    const { user } = await worker();
    const e = await store().get(C.enquiries, id);
    if (e?.owner_id && e.owner_id !== user.id) return { ok: false, error: "Someone already took this enquiry" };
    await updateEnquiry(id, { owner_id: user.id }, user.id);
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function setStatus(id: string, field: "qualification" | "contact" | "conversion", value: Qual | Contact | Conv, reason?: string | null): Promise<Result> {
  try {
    const { user } = await worker();
    await guard(user, id);
    const patch: Record<string, unknown> = { [field]: value };
    if (field === "qualification") patch.reason_code = value === "junk" || value === "not_qualified" ? reason ?? null : null;
    if (field === "contact" && value === "closed") patch.next_followup_at = null;
    await updateEnquiry(id, patch, user.id);
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function logCall(id: string, outcome: "reached" | "no_answer" | "busy" | "wrong_number", note: string, followupAt?: string | null): Promise<Result> {
  try {
    const { user } = await worker();
    await guard(user, id);
    const e = await store().get(C.enquiries, id);
    if (!e) throw new Error("Enquiry not found");
    const labels = { reached: "Reached", no_answer: "No answer", busy: "Busy", wrong_number: "Wrong number" };
    await logActivity({ enquiry_id: id, enquiry_name: e.name, actor_id: user.id, type: "call", outcome, note: note?.trim().slice(0, 2000) || labels[outcome] });
    const patch: Record<string, unknown> = {};
    if (outcome === "reached") { patch.contact = followupAt ? "follow_up" : "reached"; patch.next_followup_at = followupAt ?? null; }
    if (outcome === "no_answer" || outcome === "busy") { patch.contact = "attempted"; patch.next_followup_at = followupAt ?? new Date(Date.now() + 2 * 3600 * 1000).toISOString(); }
    if (outcome === "wrong_number") Object.assign(patch, { contact: "closed", qualification: "junk", reason_code: "Wrong number", next_followup_at: null });
    await updateEnquiry(id, patch, user.id);
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function setFollowup(id: string, at: string): Promise<Result> {
  try {
    const { user } = await worker();
    await guard(user, id);
    if (Number.isNaN(Date.parse(at))) return { ok: false, error: "Pick a valid time" };
    const e = await updateEnquiry(id, { next_followup_at: at, contact: "follow_up" }, user.id);
    await logActivity({ enquiry_id: id, enquiry_name: e.name, actor_id: user.id, type: "followup", note: "Follow-up set", meta: { at } });
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function addNote(id: string, note: string): Promise<Result> {
  try {
    if (!note.trim()) return { ok: false, error: "Write a note first" };
    const { user } = await worker();
    const e = await store().get(C.enquiries, id);
    if (!e) throw new Error("Enquiry not found");
    await logActivity({ enquiry_id: id, enquiry_name: e.name, actor_id: user.id, type: "note", note: note.trim().slice(0, 2000) });
    await bumpLive();
    return done([`/enquiries/${id}`]);
  } catch (e) { return fail(e); }
}

export async function requestAppointment(enquiryId: string, doctorId: string | null, notes: string): Promise<Result> {
  try {
    const { user } = await worker();
    await guard(user, enquiryId);
    const a = await createAppointment(enquiryId, doctorId || null, notes || null, user.id);
    done([`/enquiries/${enquiryId}`]);
    return { ok: true, id: a.id };
  } catch (e) { return fail(e); }
}

export async function bookSlot(appointmentId: string, slotId: string, sendConfirmation: boolean): Promise<Result> {
  try {
    const { user } = await worker();
    const a = await bookAppointment(appointmentId, slotId, user.id).catch((e) => {
      if (String(e).includes("SLOT_TAKEN")) throw new Error("That slot was just taken. Pick another.");
      throw e;
    });
    if (sendConfirmation) {
      const e = await store().get(C.enquiries, a.enquiry_id);
      if (e?.whatsapp_opt_in) await sendOnEnquiry(a.enquiry_id, { templateKey: "confirmation", actorId: user.id });
    }
    return done([`/enquiries/${a.enquiry_id}`]);
  } catch (e) { return fail(e); }
}

export async function setAppointmentStatus(appointmentId: string, status: Appt): Promise<Result> {
  try {
    const { user } = await worker();
    if (status === "booked") return { ok: false, error: "Choose a slot to book" };
    const a = await changeAppointmentStatus(appointmentId, status, user.id);
    return done([`/enquiries/${a.enquiry_id}`]);
  } catch (e) { return fail(e); }
}

export async function sendMessage(enquiryId: string, opts: { templateKey?: string; text?: string }): Promise<Result> {
  try {
    const { user } = await worker();
    await guard(user, enquiryId);
    const r = await sendOnEnquiry(enquiryId, { ...opts, actorId: user.id });
    done([`/enquiries/${enquiryId}`]);
    return r.ok ? { ok: true } : { ok: false, error: `Not delivered: ${r.error}` };
  } catch (e) { return fail(e); }
}

export async function markRead(conversationId: string): Promise<Result> {
  try {
    await me();
    await store().update(C.conversations, conversationId, { unread: 0 });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Staff pause the assistant on a chat to take over, or hand it back. */
export async function setAssistant(conversationId: string, on: boolean): Promise<Result> {
  try {
    const { user } = await worker();
    const s = store();
    const conv = await s.get(C.conversations, conversationId);
    if (!conv) throw new Error("Conversation not found");
    await s.update(C.conversations, conversationId, { ai_paused: !on });
    await logActivity({ enquiry_id: conv.enquiry_id, enquiry_name: conv.enquiry_name, actor_id: user.id, type: "message", note: on ? "Assistant switched back on for this chat" : "Staff took over the chat from the assistant" });
    await bumpLive();
    return done([`/enquiries/${conv.enquiry_id}`]);
  } catch (e) { return fail(e); }
}

/** Demo only: type a message as if the patient sent it, to show the assistant replying. */
export async function simulatePatientReply(conversationId: string, text: string): Promise<Result> {
  try {
    await worker();
    if (!simulationAllowed()) return { ok: false, error: "Simulation is switched off" };
    if (!text.trim()) return { ok: false, error: "Type a message" };
    const conv = await store().get(C.conversations, conversationId);
    if (!conv) throw new Error("Conversation not found");
    await receiveWhatsApp({ from: conv.enquiry_phone, name: conv.enquiry_name, text: text.trim().slice(0, 1000) });
    return done([`/enquiries/${conv.enquiry_id}`]);
  } catch (e) { return fail(e); }
}

export async function retryAssistant(conversationId: string): Promise<Result> {
  try {
    await worker();
    await runAssistant(conversationId);
    return done();
  } catch (e) { return fail(e); }
}

export async function runSimulation(kind: "meta" | "whatsapp"): Promise<Result> {
  try {
    await worker();
    if (!simulationAllowed()) return { ok: false, error: "Simulation is switched off" };
    const r = kind === "meta" ? await simulateMetaLead() : await simulateWhatsApp();
    done();
    return { ok: true, id: r.id };
  } catch (e) { return fail(e); }
}

export async function resetDemo(): Promise<Result> {
  try {
    const { user } = await me();
    if (user.role !== "admin") return { ok: false, error: "Only an admin can reset the demo" };
    if (!simulationAllowed()) return { ok: false, error: "Reset is off for a live hospital (ALLOW_SIMULATION=false)" };
    await seedDemo(store());
    invalidateRef();
    return done(["/admin", "/qr"]);
  } catch (e) { return fail(e); }
}

async function adminOnly() {
  const m = await me();
  if (m.user.role !== "admin") throw new Error("Only an admin can change this");
  return m;
}

export async function updateHospital(form: FormData): Promise<Result> {
  try {
    await adminOnly();
    await store().update(C.hospital, "main", {
      name: String(form.get("name") || "").trim().slice(0, 120),
      logo_url: String(form.get("logo_url") || "").trim() || null,
      phone: String(form.get("phone") || "").trim() || null,
      opd_hours: String(form.get("opd_hours") || "").trim().slice(0, 200) || null,
      sla_minutes: Math.max(1, Number(form.get("sla_minutes") || 15)),
      conversion_rule: form.get("conversion_rule") === "booked" ? "booked" : "attended",
      ai_enabled: form.get("ai_enabled") === "on",
    });
    invalidateRef();
    return done(["/admin"]);
  } catch (e) { return fail(e); }
}

export async function createQrSource(form: FormData): Promise<Result> {
  try {
    const { user } = await me();
    if (!["admin", "marketing"].includes(user.role)) return { ok: false, error: "Only admin or marketing can add QR points" };
    const name = String(form.get("name") || "").trim();
    if (!name) return { ok: false, error: "Give the QR point a name" };
    const code = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) + "-" + Math.random().toString(36).slice(2, 6);
    const id = newId();
    await store().set(C.campaigns, id, {
      source: "qr", name, qr_code: code, external_id: null, active: true, created_at: nowIso(),
      department_id: String(form.get("department_id") || "") || null,
      branch_id: String(form.get("branch_id") || "") || null,
      spend_inr: Math.max(0, Number(form.get("spend_inr") || 0)),
      privacy_text: String(form.get("privacy_text") || "").trim() || "We use your details only to arrange your visit.",
    });
    invalidateRef();
    return done(["/qr"]);
  } catch (e) { return fail(e); }
}

export async function toggleCampaign(id: string, active: boolean): Promise<Result> {
  try {
    const { user } = await me();
    if (!["admin", "marketing"].includes(user.role)) return { ok: false, error: "Only admin or marketing can change this" };
    await store().update(C.campaigns, id, { active });
    invalidateRef();
    return done(["/qr", "/admin"]);
  } catch (e) { return fail(e); }
}

export async function createMetaCampaign(form: FormData): Promise<Result> {
  try {
    await adminOnly();
    const id = newId();
    await store().set(C.campaigns, id, {
      source: "meta", name: String(form.get("name") || "").trim(), external_id: String(form.get("external_id") || "").trim() || null,
      qr_code: null, active: true, created_at: nowIso(), privacy_text: null,
      department_id: String(form.get("department_id") || "") || null, branch_id: String(form.get("branch_id") || "") || null,
      spend_inr: Math.max(0, Number(form.get("spend_inr") || 0)),
    });
    invalidateRef();
    return done(["/admin"]);
  } catch (e) { return fail(e); }
}
