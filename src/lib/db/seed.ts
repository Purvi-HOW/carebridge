/**
 * Demo data for Sunrise Multispeciality Hospital (fictional; every name and number is made up).
 * About 50 enquiries: 38 from the last four weeks and 12 arriving today.
 * Used by `npm run seed`, by Admin → Reset demo data, and by preview mode.
 * Staff profiles are kept; everything else is rebuilt.
 */
import type { Row, Store } from "./store";
import { BUSINESS, C, REFERENCE } from "./collections";

export const STAFF: [email: string, name: string, role: string][] = [
  ["admin@demo.carebridge.in", "Admin", "admin"],
  ["meera@demo.carebridge.in", "Meera P.", "supervisor"],
  ["priya@demo.carebridge.in", "Priya S.", "agent"],
  ["arjun@demo.carebridge.in", "Arjun M.", "agent"],
  ["neha@demo.carebridge.in", "Neha K.", "agent"],
  ["ravi@demo.carebridge.in", "Ravi K.", "agent"],
  ["kiran@demo.carebridge.in", "Kiran D.", "front_desk"],
  ["vikram@demo.carebridge.in", "Vikram J.", "marketing"],
];

const FIRSTS = ["Ramesh", "Anjali", "Fatima", "Suresh", "Lakshmi", "Mohammed", "Kavya", "Venkat", "Deepa", "Imran", "Swathi", "Prakash", "Divya", "Harish", "Nandini", "Rahul", "Sneha", "Kiran", "Padma", "Arif", "Meena", "Gopal", "Ayesha", "Sai", "Rekha", "Naveen", "Shalini", "Bhavana", "Srinivas"];
const LASTS = ["Kumar", "Reddy", "Begum", "Naidu", "Prasad", "Irfan", "Rao", "Sharma", "Khan", "Iyer", "Varma", "Gupta", "Patel", "Menon", "Das", "Pillai", "Shetty", "Joshi", "Ali", "Chowdary"];
const NEEDS: Record<string, string[]> = {
  ortho: ["Knee pain for 3 months, wants consultation", "Asking about knee replacement cost", "Second opinion on surgery", "Mother has knee pain, can't climb stairs"],
  cardio: ["Wants a full heart check-up", "Chest discomfort while walking", "BP follow-up", "Asking about the heart package price"],
  gyn: ["Routine check-up", "PCOD consultation", "Pregnancy consultation", "Wants a mammogram"],
  gen: ["Fever for 4 days", "Diabetes review", "General health check", "Thyroid follow-up"],
};
const JUNK = ["Wrong number", "Not interested", "Price enquiry only", "Test lead"];

/** Writes the staff profiles. `ids` maps email → Firebase Auth uid (preview mode makes its own). */
export async function seedProfiles(s: Store, ids: Record<string, string>) {
  const teams: Record<string, [string, string[]]> = {
    "priya@demo.carebridge.in": ["Team A", ["ortho", "gen"]], "arjun@demo.carebridge.in": ["Team B", ["cardio", "gen"]],
    "neha@demo.carebridge.in": ["Team B", ["gyn", "gen"]], "ravi@demo.carebridge.in": ["Team A", ["ortho", "cardio"]],
  };
  await s.setMany(C.profiles, STAFF.map(([email, full_name, role]) => ({
    id: ids[email], email, full_name, role, active: true, team: teams[email]?.[0] ?? null,
    department_ids: (teams[email]?.[1] ?? []).map((d) => `dept-${d}`), last_assigned_at: null,
  })));
}

export async function seedDemo(s: Store) {
  for (const c of [...BUSINESS, ...REFERENCE]) await s.clear(c);
  const profiles = await s.query(C.profiles);
  const byEmail = (e: string) => profiles.find((p) => p.email === e)?.id ?? null;
  const ag = ["priya", "arjun", "neha", "ravi"].map((n) => byEmail(`${n}@demo.carebridge.in`));
  const speed = [6, 9, 11, 24]; // minutes to first call, per agent
  const nameOf = (id: string | null) => profiles.find((p) => p.id === id)?.full_name ?? null;

  const now = Date.now();
  const iso = (t: number) => new Date(t).toISOString();
  const IST = 330 * 60_000;
  const istMidnight = (offset: number) => { const d = new Date(now + IST); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + offset); return d.getTime() - IST; };

  await s.set(C.hospital, "main", {
    name: "Sunrise Multispeciality Hospital", logo_url: null, timezone: "Asia/Kolkata", sla_minutes: 15, conversion_rule: "attended",
    ai_enabled: true, opd_hours: "Monday to Saturday, 10 am to 5 pm. Emergency open 24 hours.", phone: "+91 40 4000 0000",
  });
  const B = { bh: "branch-bh", kp: "branch-kp" };
  await s.setMany(C.branches, [
    { id: B.bh, name: "Banjara Hills", address: "Road No. 12, Banjara Hills, Hyderabad" },
    { id: B.kp, name: "Kukatpally", address: "JNTU Road, Kukatpally, Hyderabad" },
  ]);
  const D = { ortho: "dept-ortho", cardio: "dept-cardio", gyn: "dept-gyn", gen: "dept-gen" };
  await s.setMany(C.departments, [
    { id: D.ortho, name: "Orthopaedics" }, { id: D.cardio, name: "Cardiology" }, { id: D.gyn, name: "Gynaecology" }, { id: D.gen, name: "General Medicine" },
  ]);
  const doctors = [
    ["doc-srinivas", "Dr Srinivas Rao", D.ortho, B.kp, 800], ["doc-meena", "Dr Meena Iyer", D.ortho, B.bh, 900],
    ["doc-anil", "Dr Anil Reddy", D.cardio, B.bh, 1000], ["doc-kavitha", "Dr Kavitha Nair", D.cardio, B.kp, 900],
    ["doc-sunita", "Dr Sunita Rao", D.gyn, B.bh, 800], ["doc-farah", "Dr Farah Khan", D.gyn, B.kp, 800],
    ["doc-rajesh", "Dr Rajesh Gupta", D.gen, B.bh, 600], ["doc-lakshmi", "Dr Lakshmi Menon", D.gen, B.kp, 600],
  ].map(([id, name, department_id, branch_id, fee_inr]) => ({ id, name, department_id, branch_id, fee_inr })) as Row[];
  await s.setMany(C.doctors, doctors);

  const t0 = iso(now - 40 * 86400000);
  const camp = (id: string, source: string, name: string, department_id: string | null, branch_id: string, spend_inr: number, extra: Row = {}) =>
    ({ id, source, name, department_id, branch_id, spend_inr, active: true, external_id: null, qr_code: null, privacy_text: null, created_at: t0, ...extra });
  const K = {
    knee: camp("camp-knee", "meta", "Knee replacement", D.ortho, B.kp, 9800, { external_id: "demo-form-knee" }),
    heart: camp("camp-heart", "meta", "Heart check-up", D.cardio, B.bh, 6400, { external_id: "demo-form-heart" }),
    womens: camp("camp-womens", "qr", "Women's health camp", D.gyn, B.bh, 3000, { qr_code: "womens-camp", privacy_text: "We use your details only to arrange your visit." }),
    opd: camp("camp-opd", "qr", "OPD lobby", D.gen, B.bh, 0, { qr_code: "opd-lobby", privacy_text: "We use your details only to arrange your visit." }),
    wa: camp("camp-ctwa", "whatsapp", "Click-to-WhatsApp", D.gen, B.bh, 2500, { external_id: "demo-ctwa" }),
    phone: camp("camp-phone", "phone", "Phone line", null, B.bh, 0),
    walk: camp("camp-walk", "walk_in", "Front desk walk-in", null, B.bh, 0),
  };
  await s.setMany(C.campaigns, Object.values(K));

  await s.setMany(C.reasons, [
    ...["Wrong number", "Not interested", "Price enquiry only", "Test lead", "Duplicate"].map((label) => ({ kind: "junk", label })),
    ...["Outside service area", "Service not offered", "Insurance not accepted"].map((label) => ({ kind: "not_qualified", label })),
    ...["Chose another hospital", "Too expensive", "No response after 3 attempts"].map((label) => ({ kind: "lost", label })),
  ].map((r, i) => ({ id: `reason-${i}`, ...r })));
  await s.setMany(C.rules, [
    { id: "rule-ortho", name: "Orthopaedics → Team A", department_id: D.ortho, team: "Team A", priority: 10, active: true },
    { id: "rule-cardio", name: "Cardiology → Team B", department_id: D.cardio, team: "Team B", priority: 10, active: true },
    { id: "rule-gyn", name: "Gynaecology → Team B", department_id: D.gyn, team: "Team B", priority: 10, active: true },
    { id: "rule-any", name: "Everything else → any agent", department_id: null, team: null, priority: 100, active: true },
  ]);
  await s.setMany(C.templates, [
    ["ack", "Acknowledgement", "Namaste {{name}}. Thank you for reaching {{hospital}}. Our team will call you within 15 minutes."],
    ["callback", "Callback", "Hi {{name}}, we tried calling you from {{hospital}}. When is a good time to call back?"],
    ["confirmation", "Confirmation", "Your appointment with {{doctor}} on {{time}} at {{branch}} is confirmed. Please arrive 15 minutes early."],
    ["directions", "Directions", "{{hospital}}, {{branch}}. Directions: https://maps.google.com/?q={{branch}}"],
    ["reminder", "Reminder", "Reminder: your appointment with {{doctor}} is at {{time}} tomorrow. Reply 1 to confirm or 2 to reschedule."],
  ].map(([key, lbl, body]) => ({ id: `tpl-${key}`, key, label: lbl, body, wa_template_name: `carebridge_${key}`, language: "en" })));

  const enquiries: Row[] = [], activities: Row[] = [], appointments: Row[] = [], locks: Row[] = [], convs: Row[] = [], msgs: Row[] = [];
  const act = (e: Row, type: string, note: string, at: number, actor: string | null = null, outcome: string | null = null) =>
    activities.push({ id: crypto.randomUUID(), enquiry_id: e.id, enquiry_name: e.name, actor_id: actor, actor_name: nameOf(actor), type, note, outcome, meta: {}, created_at: iso(at) });
  const doctorFor = (dept: string, branch: string) => doctors.find((d) => d.department_id === dept && d.branch_id === branch) ?? doctors.find((d) => d.department_id === dept)!;
  const usedSlots = new Set<string>();
  const slotOn = (doctorId: string, dayStart: number) => {
    for (let k = 0; k < 14; k++) {
      const t = iso(dayStart + (600 + k * 30) * 60_000);
      const id = `${doctorId}_${t.replace(/[^0-9]/g, "")}`;
      if (!usedSlots.has(id)) { usedSlots.add(id); return { t, id }; }
    }
    return null;
  };
  const deptKey = (d: string) => Object.entries(D).find(([, v]) => v === d)![0];
  let seq = 1001, n = 0;

  // campaign, valid, attended, booked today, booked yesterday (unmarked), no-show, cancelled, junk, not qualified
  const plan: [Row, number, number, number, number, number, number, number, number][] = [
    [K.knee, 8, 4, 1, 0, 1, 0, 3, 1],
    [K.heart, 4, 1, 1, 0, 0, 1, 3, 1],
    [K.womens, 6, 4, 1, 0, 0, 0, 0, 0],
    [K.opd, 4, 2, 0, 1, 0, 0, 1, 0],
    [K.wa, 2, 1, 0, 0, 0, 0, 1, 0],
    [K.phone, 2, 1, 0, 0, 0, 0, 0, 0],
    [K.walk, 2, 1, 0, 0, 0, 0, 0, 0],
  ];
  for (const [c, valid, attended, bToday, bYday, noShow, cancelled, junk, nq] of plan) {
    const total = valid + junk + nq;
    for (let i = 1; i <= total; i++) {
      n++;
      const a = n % 4;
      const owner = ag[a];
      const branch = i % 3 === 0 ? (c.branch_id === B.bh ? B.kp : B.bh) : c.branch_id;
      const dept = c.department_id ?? D.gen;
      const created = istMidnight(-(2 + ((n * 5) % 26))) + (9 + (n % 9)) * 3600000 + ((n * 13) % 60) * 60000;
      const isValid = i <= valid, isJunk = !isValid && i <= valid + junk;
      const e: Row = {
        id: crypto.randomUUID(), ref: `CB-${seq++}`,
        name: `${FIRSTS[(n * 7) % FIRSTS.length]} ${LASTS[(n * 3) % LASTS.length]}`,
        phone: "+91 9" + String((n * 7919 + 13) % 1000000000).padStart(9, "0"),
        source: c.source, campaign_id: c.id, branch_id: branch, department_id: dept, owner_id: owner,
        need: NEEDS[deptKey(dept)][n % 4], preferred_time: ["Morning", "Afternoon", "Evening"][n % 3], external_id: null,
        qualification: isValid ? "valid" : isJunk ? "junk" : "not_qualified", contact: isValid ? "reached" : "closed",
        appointment: null, conversion: "not_set", reason_code: isValid ? null : isJunk ? JUNK[n % 4] : "Outside service area",
        next_followup_at: null, first_contacted_at: iso(created + (speed[a] + (n % 5) - 2) * 60000), is_duplicate: false,
        whatsapp_opt_in: ["whatsapp", "qr"].includes(c.source) || n % 2 === 0, privacy_accepted: true, captured_via: c.source,
        created_at: iso(created), updated_at: iso(created),
      };
      e.phone_normalized = e.phone.replace(/\D/g, "").slice(-10);
      enquiries.push(e);
      act(e, "created", `Enquiry created from ${c.source.replace("_", "-")}`, created);
      act(e, "call", isValid ? "Reached. Interested in a consultation." : "Reached. Not a fit.", created + speed[a] * 60000, owner, "reached");

      const apptKinds = [...Array(attended).fill("attended"), ...Array(bToday).fill("today"), ...Array(bYday).fill("yday"), ...Array(noShow).fill("no_show"), ...Array(cancelled).fill("cancelled")];
      const kind = isValid ? apptKinds[i - 1] : undefined;
      if (kind) {
        const doc = doctorFor(dept, branch);
        const day = kind === "today" ? istMidnight(0) : kind === "yday" ? istMidnight(-1) : created - (created + IST) % 86400000 + (kind === "no_show" ? 3 : 2) * 86400000;
        const slot = kind === "cancelled" ? null : slotOn(doc.id, day);
        const status = kind === "today" || kind === "yday" ? "booked" : kind;
        const ap = {
          id: crypto.randomUUID(), enquiry_id: e.id, enquiry_name: e.name, enquiry_ref: e.ref, doctor_id: doc.id, branch_id: doc.branch_id, department_id: dept,
          starts_at: slot?.t ?? null, status, notes: kind === "cancelled" ? "Patient travelling" : null, created_by: owner,
          created_at: iso(created + 20 * 60000), updated_at: iso(created + 20 * 60000),
        };
        appointments.push(ap);
        if (slot) locks.push({ id: slot.id, appointment_id: ap.id, doctor_id: doc.id, starts_at: slot.t });
        e.appointment = status;
        if (status === "attended") e.conversion = "converted";
        if (status === "cancelled") e.conversion = "not_converted";
        act(e, "appointment", `Appointment ${status.replace("_", "-")}${slot && status === "booked" ? "" : ""}`, created + 20 * 60000, owner);
      } else if (isValid && i % 2 === 0) {
        e.contact = "follow_up";
        e.next_followup_at = iso(created + 86400000);
      }
    }
  }

  // Follow-ups: the four most recent are overdue (three on Ravi); the rest are due later today or tomorrow.
  const fu = enquiries.filter((e) => e.contact === "follow_up").sort((a, b) => b.created_at.localeCompare(a.created_at));
  fu.forEach((e, k) => {
    if (k < 4) { e.next_followup_at = iso(now - (1 + k * 2) * 3600000); if (k < 3) e.owner_id = ag[3]; }
    else e.next_followup_at = iso(now + (2 + ((k * 7) % 20)) * 3600000);
  });

  // Today's live queue: 12 new enquiries, 5 unassigned, one duplicate phone, one failed WhatsApp.
  const today: [Row, string, string][] = [
    [K.womens, D.gyn, B.bh], [K.knee, D.ortho, B.kp], [K.wa, D.cardio, B.bh], [K.heart, D.cardio, B.kp], [K.opd, D.gen, B.bh], [K.phone, D.gen, B.bh],
    [K.heart, D.cardio, B.bh], [K.wa, D.gyn, B.kp], [K.womens, D.gyn, B.bh], [K.heart, D.cardio, B.bh], [K.walk, D.ortho, B.kp], [K.opd, D.gen, B.bh],
  ];
  const oldest = [...enquiries].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  today.forEach(([c, dept, branch], k) => {
    const i = k + 1;
    n++;
    const created = now - (4 + i * 11) * 60000;
    const owner = i <= 5 ? null : ag[i % 4];
    const phone = i === 4 ? oldest.phone : "+91 8" + String((n * 6151 + 7) % 1000000000).padStart(9, "0");
    const e: Row = {
      id: crypto.randomUUID(), ref: `CB-${seq++}`,
      name: i === 1 ? "Anjali Reddy" : i === 2 ? "Ramesh Kumar" : i === 3 ? "Fatima Begum" : `${FIRSTS[(n * 11) % FIRSTS.length]} ${LASTS[(n * 7) % LASTS.length]}`,
      phone, phone_normalized: phone.replace(/\D/g, "").slice(-10), source: c.source, campaign_id: c.id, branch_id: branch, department_id: dept, owner_id: owner,
      need: NEEDS[deptKey(dept)][i % 4], preferred_time: ["Morning", "Afternoon", "Evening"][i % 3], external_id: null,
      qualification: "new", contact: "not_contacted", appointment: null, conversion: "not_set", reason_code: null, next_followup_at: null, first_contacted_at: null,
      is_duplicate: i === 4, whatsapp_opt_in: ["whatsapp", "qr"].includes(c.source), privacy_accepted: true, captured_via: c.source,
      created_at: iso(created), updated_at: iso(created),
    };
    enquiries.push(e);
    act(e, "created", `Enquiry created from ${c.source.replace("_", "-")}`, created);
    if (owner) act(e, "assigned", `Routed to ${nameOf(owner)}`, created);
    if (c.source === "whatsapp") {
      const conv: Row = { id: crypto.randomUUID(), enquiry_id: e.id, enquiry_name: e.name, enquiry_ref: e.ref, enquiry_phone: e.phone, phone_normalized: e.phone_normalized,
        assigned_to: owner, unread: 1, last_message_at: iso(created), last_body: "", last_direction: "inbound", has_failed: false, ai_paused: i === 3 };
      const body = i === 3 ? "Hello, I want to book a heart check-up for my father. What are the timings?" : "Hi, is Dr Sunita Rao available this week?";
      msgs.push({ id: crypto.randomUUID(), conversation_id: conv.id, direction: "inbound", body, state: "received", error: null, template_name: null, wa_message_id: null, sent_by: null, by_ai: false, created_at: iso(created) });
      conv.last_body = body;
      if (i === 3) {
        const fail = "Namaste Fatima. Thank you for reaching Sunrise Multispeciality Hospital. Our team will call you within 15 minutes.";
        msgs.push({ id: crypto.randomUUID(), conversation_id: conv.id, direction: "outbound", body: fail, state: "failed", error: "131026: Message undeliverable", template_name: "ack", wa_message_id: null, sent_by: null, by_ai: false, created_at: iso(created + 60000) });
        Object.assign(conv, { has_failed: true, last_body: fail, last_direction: "outbound", last_message_at: iso(created + 60000) });
      }
      convs.push(conv);
    }
  });

  // A few older WhatsApp threads, including one the assistant handled.
  enquiries.filter((e) => e.source === "whatsapp" && e.contact !== "not_contacted").slice(0, 2).forEach((e, k) => {
    const conv: Row = { id: crypto.randomUUID(), enquiry_id: e.id, enquiry_name: e.name, enquiry_ref: e.ref, enquiry_phone: e.phone, phone_normalized: e.phone_normalized,
      assigned_to: e.owner_id, unread: 0, last_message_at: iso(now - 2 * 86400000), last_body: "Thank you, the call helped.", last_direction: "inbound", has_failed: false, ai_paused: true };
    const m = (direction: string, body: string, at: number, by_ai = false) =>
      msgs.push({ id: crypto.randomUUID(), conversation_id: conv.id, direction, body, state: direction === "inbound" ? "received" : "read", error: null, template_name: null, wa_message_id: null, sent_by: null, by_ai, created_at: iso(at) });
    m("inbound", k === 0 ? "Hi, what are the OPD timings at Banjara Hills?" : "Hi, I saw your ad. Can I get an appointment?", now - 3 * 86400000);
    m("outbound", k === 0
      ? "Namaste! OPD at Banjara Hills is open Monday to Saturday, 10 am to 5 pm. Would you like me to ask our team to book a visit for you?"
      : "Namaste! I've asked our team to arrange your appointment. Someone will call you shortly.", now - 3 * 86400000 + 30000, true);
    m("inbound", "Thank you, the call helped.", now - 2 * 86400000);
    convs.push(conv);
  });

  await s.setMany(C.enquiries, enquiries);
  await s.setMany(C.activities, activities);
  await s.setMany(C.appointments, appointments);
  await s.setMany(C.slotLocks, locks);
  await s.setMany(C.conversations, convs);
  await s.setMany(C.messages, msgs);
  await s.setMany(C.events, [
    ["meta", "lead.received", "simulated", null, 40], ["whatsapp", "message.status", "failed", "Message undeliverable: recipient not on WhatsApp", 35],
    ["qr", "form.submitted", "ok", null, 15], ["ai", "assistant.reply", "ok", null, 3 * 1440],
  ].map(([provider, kind, status, error, mins], i) => ({ id: `ev-${i}`, provider, kind, status, error, payload: {}, created_at: iso(now - (mins as number) * 60000) })));
  await s.set("counters", "enquiry", { value: seq - 1 });
  await s.set(C.live, "state", { version: now, at: iso(now) });
  return { enquiries: enquiries.length, appointments: appointments.length, conversations: convs.length };
}
