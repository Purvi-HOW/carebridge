import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession, canWork } from "@/lib/auth";
import { appointmentsFor, C, conversationFor, freeSlots as findFreeSlots, messagesFor } from "@/lib/db/repo";
import { sortBy, store } from "@/lib/db/store";
import { ago, dayTime, showPhone, time } from "@/lib/format";
import { APPT, SOURCE } from "@/lib/status";
import { Pill } from "@/components/Pill";
import { StatusControls, CallPanel, WhatsAppPanel, AppointmentPanel, OwnerSelect } from "./parts";

export const dynamic = "force-dynamic";

export default async function EnquiryPage({ params }: { params: { id: string } }) {
  const { profile, r } = await getSession();
  const raw = await store().get(C.enquiries, params.id);
  if (!raw) notFound();
  const e: any = {
    ...raw, campaigns: { name: r.name("campaigns", raw.campaign_id) }, departments: { name: r.name("departments", raw.department_id) },
    branches: { name: r.name("branches", raw.branch_id) }, owner: raw.owner_id ? { id: raw.owner_id, full_name: r.name("profiles", raw.owner_id) } : null,
  };
  const masked = profile.role === "marketing";
  const work = canWork(profile.role);

  const deptDocs = r.doctors.filter((d) => !e.department_id || d.department_id === e.department_id);
  const [actsRaw, conv, appts, dupsRaw, freeSlots] = await Promise.all([
    store().query(C.activities, { where: [["enquiry_id", "==", e.id]] }),
    conversationFor(e.id),
    appointmentsFor(e.id),
    e.phone_normalized ? store().query(C.enquiries, { where: [["phone_normalized", "==", e.phone_normalized]], limit: 6 }) : Promise.resolve([]),
    work ? findFreeSlots(deptDocs.map((d) => d.id), 7) : Promise.resolve([]),
  ]);
  const acts = sortBy(actsRaw, "created_at", "desc").map((a) => ({ ...a, actor: a.actor_id ? { full_name: a.actor_name ?? r.name("profiles", a.actor_id) } : null }));
  const dups = dupsRaw.filter((d) => d.id !== e.id).slice(0, 5);
  const messages = conv ? await messagesFor(conv.id) : [];
  const current = appts[0] as any;
  const reasons = r.reasons;
  const agents = r.profiles.filter((p) => p.role === "agent" && p.active !== false);
  const [code] = SOURCE[e.source as keyof typeof SOURCE];

  return (
    <div className="mx-auto flex max-w-[1320px] flex-col gap-7">
      <p className="index"><Link href="/queue" className="hover:text-ink">Work queue</Link> → {e.ref}</p>

      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">{[e.departments?.name, e.branches?.name, `${code} / ${e.campaigns?.name ?? SOURCE[e.source as keyof typeof SOURCE][1]}`].filter(Boolean).join(" · ")}</p>
          <h1 className="h1 mt-3 !text-[44px]">{e.name}.</h1>
          <p className="mt-1.5 text-lg text-muted">
            <span className="font-mono text-base">{showPhone(e.phone, masked)}</span> · created {ago(e.created_at)}
            {e.preferred_time && <> · prefers {e.preferred_time.toLowerCase()}</>}
          </p>
          {e.need && <p className="mt-2 max-w-[640px] text-[15px]">“{e.need}”</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {work && !masked && <a href={`tel:${e.phone.replace(/\s/g, "")}`} className="btn btn-dark h-11 px-5">Call now</a>}
          <OwnerSelect id={e.id} ownerId={e.owner_id} agents={agents} canAssign={["admin", "supervisor"].includes(profile.role)} canTake={profile.role === "agent" && !e.owner_id} ownerName={e.owner?.full_name ?? null} />
        </div>
      </div>

      {dups.length > 0 && (
        <div className="border border-wait bg-wait-bg px-4 py-3 text-sm text-wait">
          <b>Same phone number</b> as {dups.map((d: any, i: number) => (
            <span key={d.id}>{i > 0 && ", "}<Link className="underline" href={`/enquiries/${d.id}`}>{d.name} ({d.ref}, {ago(d.created_at)})</Link></span>
          ))}. Check before calling twice.
        </div>
      )}

      <StatusControls
        id={e.id}
        disabled={!work}
        qualification={e.qualification}
        contact={e.contact}
        conversion={e.conversion}
        appointment={e.appointment}
        reason={e.reason_code}
        reasons={reasons as any}
      />

      <div className="flex flex-wrap items-start gap-7">
        <section className="card min-w-0 flex-[3_1_460px]">
          <p className="index border-b border-line px-5 py-4">Timeline</p>
          <ol>
            {acts.map((a: any) => (
              <li key={a.id} className="grid grid-cols-[92px_1fr] border-b border-soft">
                <span className="px-5 py-4 font-mono text-xs text-subtle">{time(a.created_at)}<br />{new Date(a.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span>
                <div className="py-4 pr-5">
                  <p className="font-display text-[16px] font-semibold tracking-[-0.01em]">
                    {a.type === "call" ? `Call · ${a.outcome ? a.outcome.replace("_", " ") : "logged"}` : a.type === "note" ? "Note" : a.note}
                  </p>
                  {(a.type === "call" || a.type === "note") && a.note && <p className="mt-0.5 max-w-[640px] text-sm text-muted">{a.note}</p>}
                  <p className="mt-0.5 font-mono text-[11px] uppercase text-subtle">{a.actor?.full_name ?? "System"}</p>
                </div>
              </li>
            ))}
          </ol>
          {work && <CallPanel id={e.id} />}
        </section>

        <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-7">
          <WhatsAppPanel
            enquiryId={e.id}
            phone={e.phone}
            optIn={!!e.whatsapp_opt_in}
            canSend={work}
            messages={messages as any}
            conversationId={conv?.id ?? null}
            aiPaused={!!conv?.ai_paused}
            simulate={process.env.ALLOW_SIMULATION !== "false"}
          />
          <AppointmentPanel
            enquiryId={e.id}
            canEdit={work}
            current={current ? {
              id: current.id, status: current.status, doctorId: current.doctor_id,
              doctor: r.name("doctors", current.doctor_id), when: current.starts_at ? dayTime(current.starts_at) : null, branch: r.name("branches", current.branch_id),
            } : null}
            doctors={deptDocs.map((d: any) => ({ id: d.id, name: d.name, branch: r.name("branches", d.branch_id) ?? "", fee: d.fee_inr }))}
            slots={freeSlots}
            history={appts.slice(1).map((a: any) => `${APPT[a.status as keyof typeof APPT][0]}${a.starts_at ? " · " + dayTime(a.starts_at) : ""}`)}
          />
          <div className="card px-5 py-4 text-sm">
            <p className="index">Consent</p>
            <p className="mt-2">WhatsApp updates: <Pill label={e.whatsapp_opt_in ? "Opted in" : "Not given"} tone={e.whatsapp_opt_in ? "ok" : "none"} /></p>
            <p className="mt-1.5 text-muted">Privacy notice {e.privacy_accepted ? "accepted" : "not recorded"}{e.captured_via ? ` via ${String(e.captured_via).replace(/_/g, " ")}` : ""}.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
