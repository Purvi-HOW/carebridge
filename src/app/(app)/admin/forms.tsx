"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createMetaCampaign, updateHospital } from "@/lib/actions";
import type { Hospital } from "@/lib/types";

function useForm(fn: (fd: FormData) => Promise<{ ok: boolean; error?: string }>, resetOnOk = false) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const action = (fd: FormData) => start(async () => {
    const r = await fn(fd);
    setMsg(r.ok ? "Saved." : r.error ?? "Failed");
    if (r.ok) { if (resetOnOk) ref.current?.reset(); router.refresh(); }
  });
  return { pending, msg, ref, action };
}

export function HospitalForm({ hospital }: { hospital: Hospital }) {
  const f = useForm(updateHospital as any);
  return (
    <form ref={f.ref} action={f.action} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><label className="label" htmlFor="hn">Hospital name</label><input id="hn" name="name" className="input" defaultValue={hospital.name} required /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="hl">Logo URL (replaces the CareBridge wordmark)</label><input id="hl" name="logo_url" className="input" defaultValue={hospital.logo_url ?? ""} placeholder="https://…/logo.svg" /></div>
      <div><label className="label" htmlFor="hp">Hospital phone (used in emergency replies)</label><input id="hp" name="phone" className="input" defaultValue={hospital.phone ?? ""} placeholder="+91 40 4000 0000" /></div>
      <div><label className="label" htmlFor="ho">OPD hours (the assistant quotes this)</label><input id="ho" name="opd_hours" className="input" defaultValue={hospital.opd_hours ?? ""} placeholder="Monday to Saturday, 10 am to 5 pm" /></div>
      <div><label className="label" htmlFor="hs">First-response target (minutes)</label><input id="hs" name="sla_minutes" type="number" min={1} className="input" defaultValue={hospital.sla_minutes} /></div>
      <div><label className="label" htmlFor="hc">Counts as converted when</label>
        <select id="hc" name="conversion_rule" className="input" defaultValue={hospital.conversion_rule}><option value="attended">Patient attends</option><option value="booked">Appointment is booked</option></select></div>
      <label className="flex items-start gap-3 text-sm sm:col-span-2"><input type="checkbox" name="ai_enabled" defaultChecked={hospital.ai_enabled !== false} className="mt-0.5 h-4 w-4 accent-ink" /><span><b>WhatsApp assistant</b> replies to patients automatically (timings, locations, doctors, appointment requests). It never gives medical advice and hands over to staff when unsure.</span></label>
      <div className="flex items-center gap-3 sm:col-span-2"><button className="btn btn-primary" disabled={f.pending}>Save</button>{f.msg && <span className="text-sm text-muted">{f.msg}</span>}</div>
    </form>
  );
}

export function MetaCampaignForm({ branches, departments }: { branches: { id: string; name: string }[]; departments: { id: string; name: string }[] }) {
  const f = useForm(createMetaCampaign as any, true);
  return (
    <form ref={f.ref} action={f.action} className="mt-4 grid gap-3 sm:grid-cols-5">
      <div className="sm:col-span-2"><label className="label" htmlFor="mn">Name</label><input id="mn" name="name" required className="input" placeholder="Cataract surgery" /></div>
      <div className="sm:col-span-3"><label className="label" htmlFor="mf">Meta form ID</label><input id="mf" name="external_id" className="input font-mono" placeholder="1234567890" /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="md">Department</label><select id="md" name="department_id" className="input"><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="mb">Branch</label><select id="mb" name="branch_id" className="input"><option value="">—</option>{branches.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      <div><label className="label" htmlFor="ms">Spend ₹</label><input id="ms" name="spend_inr" type="number" min={0} className="input" defaultValue={0} /></div>
      <div className="flex items-center gap-3 sm:col-span-5"><button className="btn" disabled={f.pending}>Add campaign</button>{f.msg && <span className="text-sm text-muted">{f.msg}</span>}</div>
    </form>
  );
}
