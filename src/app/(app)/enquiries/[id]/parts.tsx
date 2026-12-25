"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addNote, assignEnquiry, assignToMe, bookSlot, logCall, requestAppointment, sendMessage, setAppointmentStatus, setAssistant, setFollowup, setStatus,
  simulatePatientReply,
} from "@/lib/actions";
import { APPT, CONTACT, CONV, QUAL, type Tone } from "@/lib/status";
import { Pill } from "@/components/Pill";

type R = { ok: true; id?: string } | { ok: false; error: string };

function useRun() {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<R>, after?: () => void) => {
    setErr(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setErr(r.error);
      else { after?.(); router.refresh(); }
    });
  };
  return { pending, err, run };
}

const Err = ({ err }: { err: string | null }) => (err ? <p role="alert" className="mt-2 text-xs text-bad">{err}</p> : null);

const TONE_TEXT: Record<Tone, string> = { ok: "text-ok", wait: "text-wait", bad: "text-bad", move: "text-move", none: "text-neutral", solid: "text-ink" };

/* ── Owner ── */
export function OwnerSelect({ id, ownerId, ownerName, agents, canAssign, canTake }: {
  id: string; ownerId: string | null; ownerName: string | null; agents: { id: string; full_name: string }[]; canAssign: boolean; canTake: boolean;
}) {
  const { pending, err, run } = useRun();
  if (canAssign)
    return (
      <span>
        <label className="sr-only" htmlFor="owner">Owner</label>
        <select id="owner" className="input h-11 w-auto min-w-[180px]" disabled={pending} defaultValue={ownerId ?? ""}
          onChange={(e) => run(() => assignEnquiry(id, e.target.value || null))}>
          <option value="">Unassigned</option>
          {agents.map((a) => <option key={a.id} value={a.id}>Owner: {a.full_name}</option>)}
        </select>
        <Err err={err} />
      </span>
    );
  if (canTake) return <button className="btn h-11" disabled={pending} onClick={() => run(() => assignToMe(id))}>Take this enquiry</button>;
  return <span className="text-sm text-muted">Owner: <b className="text-ink">{ownerName ?? "Unassigned"}</b></span>;
}

/* ── Four independent statuses ── */
export function StatusControls(p: {
  id: string; disabled: boolean; qualification: string; contact: string; conversion: string; appointment: string | null; reason: string | null;
  reasons: { kind: string; label: string }[];
}) {
  const { pending, err, run } = useRun();
  const [pendingQual, setPendingQual] = useState<string | null>(null);
  const cell = "border-line p-4 sm:p-5";
  const sel = "mt-2.5 w-full cursor-pointer bg-transparent font-mono text-[12px] font-medium uppercase outline-none disabled:cursor-default";
  const reasonList = p.reasons.filter((r) => r.kind === (pendingQual ?? p.qualification));
  return (
    <div>
      <div className="grid grid-cols-2 border border-line bg-raised lg:grid-cols-4">
        <div className={`${cell} border-b border-r lg:border-b-0`}>
          <label className="index" htmlFor="s-q">01 / Qualification</label>
          <select id="s-q" className={`${sel} ${TONE_TEXT[QUAL[p.qualification as keyof typeof QUAL][1]]}`} disabled={p.disabled || pending} value={pendingQual ?? p.qualification}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "junk" || v === "not_qualified") setPendingQual(v);
              else { setPendingQual(null); run(() => setStatus(p.id, "qualification", v as any)); }
            }}>
            {Object.entries(QUAL).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {(pendingQual || (p.reason && (p.qualification === "junk" || p.qualification === "not_qualified"))) && (
            <select aria-label="Reason" className="mt-2 w-full border border-line bg-paper p-1 text-xs" defaultValue={pendingQual ? "" : p.reason ?? ""}
              disabled={p.disabled || pending}
              onChange={(e) => e.target.value && run(() => setStatus(p.id, "qualification", (pendingQual ?? p.qualification) as any, e.target.value), () => setPendingQual(null))}>
              <option value="" disabled>Choose a reason…</option>
              {reasonList.map((r) => <option key={r.label}>{r.label}</option>)}
            </select>
          )}
        </div>
        <div className={`${cell} border-b lg:border-b-0 lg:border-r`}>
          <label className="index" htmlFor="s-c">02 / Contact</label>
          <select id="s-c" className={`${sel} ${TONE_TEXT[CONTACT[p.contact as keyof typeof CONTACT][1]]}`} disabled={p.disabled || pending} value={p.contact}
            onChange={(e) => run(() => setStatus(p.id, "contact", e.target.value as any))}>
            {Object.entries(CONTACT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className={`${cell} border-r`}>
          <p className="index">03 / Appointment</p>
          <p className="mt-2.5">{p.appointment ? <Pill label={APPT[p.appointment as keyof typeof APPT][0]} tone={APPT[p.appointment as keyof typeof APPT][1]} /> : <span className="font-mono text-[12px] uppercase text-subtle">None yet</span>}</p>
        </div>
        <div className={cell}>
          <label className="index" htmlFor="s-v">04 / Conversion</label>
          <select id="s-v" className={`${sel} ${TONE_TEXT[CONV[p.conversion as keyof typeof CONV][1]]}`} disabled={p.disabled || pending} value={p.conversion}
            onChange={(e) => run(() => setStatus(p.id, "conversion", e.target.value as any))}>
            {Object.entries(CONV).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      <Err err={err} />
    </div>
  );
}

/* ── Log a call, follow-up, note ── */
export function CallPanel({ id }: { id: string }) {
  const { pending, err, run } = useRun();
  const [mode, setMode] = useState<"call" | "followup" | "note" | null>(null);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  const reset = () => { setMode(null); setNote(""); setWhen(""); };
  const iso = when ? new Date(when).toISOString() : null;
  return (
    <div className="border-t border-line p-5">
      <div className="flex flex-wrap gap-2.5">
        <button className={`btn ${mode === "call" ? "btn-dark" : ""}`} onClick={() => setMode(mode === "call" ? null : "call")}>Log call</button>
        <button className={`btn ${mode === "followup" ? "btn-dark" : ""}`} onClick={() => setMode(mode === "followup" ? null : "followup")}>Set follow-up</button>
        <button className={`btn btn-quiet ${mode === "note" ? "btn-dark" : ""}`} onClick={() => setMode(mode === "note" ? null : "note")}>Add note</button>
      </div>
      {mode && (
        <div className="mt-4 space-y-3">
          {mode !== "followup" && (
            <div>
              <label className="label" htmlFor="note">{mode === "call" ? "What happened" : "Note"}</label>
              <textarea id="note" className="input h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
          {mode !== "note" && (
            <div>
              <label className="label" htmlFor="when">{mode === "call" ? "Follow-up (optional)" : "Call back at"}</label>
              <input id="when" type="datetime-local" className="input w-auto" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {mode === "call" && (
              <>
                <button className="btn btn-primary" disabled={pending} onClick={() => run(() => logCall(id, "reached", note, iso), reset)}>Reached</button>
                <button className="btn" disabled={pending} onClick={() => run(() => logCall(id, "no_answer", note, iso), reset)}>No answer</button>
                <button className="btn" disabled={pending} onClick={() => run(() => logCall(id, "busy", note, iso), reset)}>Busy</button>
                <button className="btn btn-quiet" disabled={pending} onClick={() => run(() => logCall(id, "wrong_number", note), reset)}>Wrong number</button>
              </>
            )}
            {mode === "followup" && <button className="btn btn-primary" disabled={pending || !iso} onClick={() => run(() => setFollowup(id, iso!), reset)}>Save follow-up</button>}
            {mode === "note" && <button className="btn btn-primary" disabled={pending || !note.trim()} onClick={() => run(() => addNote(id, note), reset)}>Save note</button>}
          </div>
          <Err err={err} />
        </div>
      )}
    </div>
  );
}

/* ── WhatsApp ── */
const TEMPLATES = [["ack", "Acknowledge"], ["callback", "Callback"], ["confirmation", "Confirmation"], ["directions", "Directions"], ["reminder", "Reminder"]];

export function WhatsAppPanel({ enquiryId, phone, optIn, canSend, messages, conversationId = null, aiPaused = false, simulate = false }: {
  enquiryId: string; phone: string; optIn: boolean; canSend: boolean;
  messages: { id: string; direction: string; body: string; state: string; error: string | null; created_at: string; by_ai?: boolean }[];
  conversationId?: string | null; aiPaused?: boolean; simulate?: boolean;
}) {
  const { pending, err, run } = useRun();
  const [text, setText] = useState("");
  const [patientText, setPatientText] = useState("");
  const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <p className="index">WhatsApp</p>
        <div className="flex items-center gap-3">
          {conversationId && (
            <span className="flex items-center gap-2">
              <span className={`font-mono text-[11px] uppercase ${aiPaused ? "text-subtle" : "text-olive"}`}>{aiPaused ? "Assistant paused" : "● Assistant on"}</span>
              {canSend && (
                <button className="border border-line px-2 py-0.5 font-mono text-[11px] uppercase hover:border-ink" disabled={pending}
                  onClick={() => run(() => setAssistant(conversationId, aiPaused))}>{aiPaused ? "Turn on" : "Take over"}</button>
              )}
            </span>
          )}
          <p className={`index ${optIn ? "!text-ok" : ""}`}>{optIn ? "Consent ✓" : "No consent"}</p>
        </div>
      </div>
      <div className="flex max-h-[360px] flex-col gap-3 overflow-y-auto bg-[#f7f7f4] px-5 py-4">
        {messages.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] px-3 py-2.5 text-sm leading-5 ${m.direction === "inbound" ? "self-start border border-line bg-raised" : m.state === "failed" ? "self-end border border-bad bg-bad-bg text-ink" : "self-end bg-ink text-paper"}`}>
            {m.body}
            <div className={`mt-1 text-right font-mono text-[11px] uppercase ${m.direction === "inbound" ? "text-subtle" : m.state === "read" ? "text-lime" : m.state === "failed" ? "text-bad" : "text-line-strong"}`}>
              {m.by_ai && <span className="mr-1.5 bg-lime px-1 text-ink">AI</span>}
              {fmt(m.created_at)}{m.direction === "outbound" && ` · ${m.state}${m.state === "read" || m.state === "delivered" ? " ✓✓" : m.state === "sent" ? " ✓" : ""}`}
            </div>
            {m.state === "failed" && (
              <div className="mt-1.5 border-t border-bad/30 pt-1.5 text-xs text-bad">
                {m.error} · <a className="font-semibold underline" href={`tel:${phone.replace(/\s/g, "")}`}>Call instead →</a>
              </div>
            )}
          </div>
        ))}
      </div>
      {canSend && (
        <>
          <div className="flex flex-wrap border-t border-line">
            {TEMPLATES.map(([k, l]) => (
              <button key={k} disabled={pending || !optIn} onClick={() => run(() => sendMessage(enquiryId, { templateKey: k }))}
                className="flex-1 border-r border-line px-2 py-3 text-[13px] font-medium last:border-r-0 hover:bg-paper disabled:text-line-strong">{l}</button>
            ))}
          </div>
          <form className="flex border-t border-line" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => sendMessage(enquiryId, { text }), () => setText("")); }}>
            <label htmlFor="wa-text" className="sr-only">Message</label>
            <input id="wa-text" className="flex-1 bg-transparent px-4 text-sm outline-none" placeholder={optIn ? "Type a reply (within 24h of their last message)" : "Patient has not opted in"} value={text} onChange={(e) => setText(e.target.value)} disabled={!optIn} />
            <button className="bg-ink px-5 py-3 text-sm font-semibold text-paper disabled:bg-line-strong" disabled={pending || !optIn || !text.trim()}>Send ↗</button>
          </form>
          {simulate && conversationId && (
            <form className="flex border-t border-dashed border-line-strong bg-[#f7f7f4]" onSubmit={(e) => { e.preventDefault(); if (patientText.trim()) run(() => simulatePatientReply(conversationId, patientText), () => setPatientText("")); }}>
              <label htmlFor="wa-sim" className="sr-only">Reply as the patient (demo)</label>
              <input id="wa-sim" className="flex-1 bg-transparent px-4 text-sm outline-none" placeholder="Demo: type as the patient to see the assistant reply" value={patientText} onChange={(e) => setPatientText(e.target.value)} />
              <button className="px-5 py-3 font-mono text-[11px] uppercase text-muted hover:text-ink disabled:text-line-strong" disabled={pending || !patientText.trim()}>{pending ? "…" : "Patient says ↵"}</button>
            </form>
          )}
          <div className="px-5"><Err err={err} /></div>
        </>
      )}
    </section>
  );
}

/* ── Appointment ── */
export function AppointmentPanel({ enquiryId, canEdit, current, doctors, slots, history }: {
  enquiryId: string; canEdit: boolean;
  current: { id: string; status: string; doctor: string | null; doctorId: string | null; when: string | null; branch: string | null } | null;
  doctors: { id: string; name: string; branch: string; fee: number | null }[];
  slots: { id: string; doctorId: string; startsAt: string }[];
  history: string[];
}) {
  const { pending, err, run } = useRun();
  const [doctorId, setDoctorId] = useState(current?.doctorId ?? doctors[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [slotId, setSlotId] = useState("");
  const [confirmWa, setConfirmWa] = useState(true);
  const byDay = useMemo(() => {
    const m = new Map<string, { id: string; label: string }[]>();
    for (const s of slots.filter((s) => s.doctorId === doctorId)) {
      const d = new Date(s.startsAt);
      const key = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
      const label = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
      m.set(key, [...(m.get(key) ?? []), { id: s.id, label }]);
    }
    return Array.from(m.entries()).slice(0, 4);
  }, [slots, doctorId]);

  const status = current?.status;
  const open = !current || ["cancelled", "no_show", "attended"].includes(status!);
  const needsSlot = status === "requested" || status === "pending" || status === "rescheduled";

  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <p className="index">Appointment</p>
        {status && <Pill label={APPT[status as keyof typeof APPT][0]} tone={APPT[status as keyof typeof APPT][1]} />}
      </div>
      {current && (
        <div className="grid grid-cols-2 border-b border-line text-sm">
          <div className="border-r border-soft px-5 py-3"><p className="index">Doctor</p><p className="mt-1 font-semibold">{current.doctor ?? "Any available"}</p></div>
          <div className="px-5 py-3"><p className="index">Slot</p><p className="mt-1 font-mono">{current.when ?? "Not booked"}</p></div>
        </div>
      )}
      {canEdit && (
        <div className="space-y-3 p-5">
          {(open || needsSlot) && (
            <div>
              <label className="label" htmlFor="doc">Doctor</label>
              <select id="doc" className="input" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlotId(""); }}>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.branch}{d.fee ? ` · ₹${d.fee}` : ""}</option>)}
              </select>
            </div>
          )}
          {open && (
            <>
              <div><label className="label" htmlFor="an">Note for the desk</label><input id="an" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Prefers mornings" /></div>
              <button className="btn btn-primary" disabled={pending} onClick={() => run(() => requestAppointment(enquiryId, doctorId, notes), () => setNotes(""))}>Request appointment</button>
            </>
          )}
          {needsSlot && (
            <>
              <p className="label">Free slots</p>
              {byDay.length === 0 && <p className="text-sm text-muted">No free slots in the next 7 days for this doctor.</p>}
              <div className="space-y-2.5">
                {byDay.map(([d, list]) => (
                  <div key={d}>
                    <p className="font-mono text-[11px] uppercase text-subtle">{d}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {list.slice(0, 10).map((s) => (
                        <button key={s.id} onClick={() => setSlotId(s.id)} className={`border px-2 py-1 font-mono text-[12px] ${slotId === s.id ? "border-ink bg-ink text-paper" : "border-line bg-raised hover:border-ink"}`}>{s.label}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={confirmWa} onChange={(e) => setConfirmWa(e.target.checked)} className="h-4 w-4 accent-ink" />Send WhatsApp confirmation</label>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" disabled={pending || !slotId} onClick={() => run(() => bookSlot(current!.id, slotId, confirmWa))}>Confirm booking →</button>
                {status === "requested" && <button className="btn" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "pending"))}>Mark pending</button>}
                <button className="btn btn-quiet" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "cancelled"))}>Cancel</button>
              </div>
            </>
          )}
          {status === "booked" && (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "attended"))}>Mark attended</button>
              <button className="btn" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "no_show"))}>No-show</button>
              <button className="btn" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "rescheduled"))}>Reschedule</button>
              <button className="btn btn-quiet" disabled={pending} onClick={() => run(() => setAppointmentStatus(current!.id, "cancelled"))}>Cancel</button>
            </div>
          )}
          <Err err={err} />
        </div>
      )}
      {history.length > 0 && (
        <div className="border-t border-line px-5 py-3">
          <p className="index">Earlier</p>
          <ul className="mt-1 text-sm text-muted">{history.map((h, i) => <li key={i}>{h}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
