"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createQrSource } from "@/lib/actions";

export function NewQrForm({ branches, departments }: { branches: { id: string; name: string }[]; departments: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  return (
    <form ref={ref} className="mt-4 grid gap-4 sm:grid-cols-2"
      action={(fd) => start(async () => { const r = await createQrSource(fd); if (!r.ok) setErr(r.error); else { ref.current?.reset(); router.refresh(); } })}>
      <div className="sm:col-span-2"><label className="label" htmlFor="qn">Name</label><input id="qn" name="name" required className="input" placeholder="OPD lobby, Kukatpally" /></div>
      <div><label className="label" htmlFor="qb">Branch</label><select id="qb" name="branch_id" className="input"><option value="">Any</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
      <div><label className="label" htmlFor="qd">Department</label><select id="qd" name="department_id" className="input"><option value="">Patient chooses</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      <div><label className="label" htmlFor="qs">Spend (₹, for cost per visit)</label><input id="qs" name="spend_inr" type="number" min="0" className="input" defaultValue="0" /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="qp">Privacy text</label><input id="qp" name="privacy_text" className="input" defaultValue="We use your details only to arrange your visit." /></div>
      {err && <p role="alert" className="text-sm text-bad sm:col-span-2">{err}</p>}
      <div className="sm:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Create QR code"}</button></div>
    </form>
  );
}
