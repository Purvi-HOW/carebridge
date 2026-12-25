"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const TIMES = ["Morning", "Afternoon", "Evening"];

export function PatientForm({ code, place, departments, fixedDepartment, privacy }: {
  code: string; place: string; departments: { id: string; name: string }[]; fixedDepartment: string | null; privacy: string;
}) {
  const router = useRouter();
  const [dept, setDept] = useState<string>(fixedDepartment ?? "");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const choice = (on: boolean) => `h-12 border-0 text-[15px] ${on ? "bg-ink font-semibold text-paper" : "bg-raised text-ink"}`;
  return (
    <form
      className="flex flex-col gap-5 px-5 pb-8 pt-7"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        const f = new FormData(e.currentTarget);
        if (!dept) return setErr("Choose a department.");
        setBusy(true);
        const res = await fetch(`/api/qr/${code}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: f.get("name"), phone: f.get("phone"), need: f.get("need"), department_id: dept, preferred_time: when,
            whatsapp_opt_in: f.get("wa") === "on", website: f.get("website"),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) { setErr(json.error ?? "Something went wrong. Please try again."); setBusy(false); return; }
        router.push(`/q/${code}/thanks?ref=${encodeURIComponent(json.ref)}&name=${encodeURIComponent(String(f.get("name")).split(" ")[0])}`);
      }}
    >
      <div>
        <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-subtle"><span className="h-2 w-2 rounded-full bg-lime outline outline-1 outline-[#7fb800]" />{place}</p>
        <h1 className="mt-3 font-display text-[32px] font-bold leading-[1.05] tracking-[-0.03em]">Book a visit.</h1>
        <p className="font-display text-[32px] leading-[1.05] tracking-[-0.03em] text-muted">We&apos;ll call to confirm.</p>
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div><label className="label" htmlFor="pn">01 / Your name</label><input id="pn" name="name" required maxLength={80} autoComplete="name" className="input h-[52px] border-ink text-base" /></div>
      <div><label className="label" htmlFor="pp">02 / Mobile</label><input id="pp" name="phone" required inputMode="tel" autoComplete="tel" placeholder="98765 43210" pattern="[0-9+ ]{10,16}" className="input h-[52px] font-mono text-base" /></div>
      {!fixedDepartment && (
        <fieldset>
          <legend className="label">03 / Department</legend>
          <div className="grid grid-cols-2 gap-px border border-line-strong bg-line-strong">
            {departments.map((d) => <button type="button" key={d.id} className={choice(dept === d.id)} onClick={() => setDept(d.id)} aria-pressed={dept === d.id}>{d.name}</button>)}
          </div>
        </fieldset>
      )}
      <div><label className="label" htmlFor="pnd">{fixedDepartment ? "03" : "04"} / What do you need? (optional)</label><input id="pnd" name="need" maxLength={200} className="input h-[52px] text-base" placeholder="Knee pain, check-up…" /></div>
      <fieldset>
        <legend className="label">{fixedDepartment ? "04" : "05"} / Best time to call</legend>
        <div className="grid grid-cols-3 gap-px border border-line-strong bg-line-strong">
          {TIMES.map((t) => <button type="button" key={t} className={choice(when === t)} onClick={() => setWhen(t)} aria-pressed={when === t}>{t}</button>)}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 text-sm text-muted"><input type="checkbox" name="wa" className="mt-0.5 h-5 w-5 shrink-0 accent-ink" />Send me appointment updates on WhatsApp</label>
      {err && <p role="alert" className="border border-bad bg-bad-bg p-3 text-sm text-bad">{err}</p>}
      <button className="flex h-14 items-center justify-between bg-lime px-5 text-base font-semibold text-ink disabled:opacity-60" disabled={busy}>
        {busy ? "Sending…" : "Request a call back"}<span aria-hidden>→</span>
      </button>
      <p className="text-xs text-subtle">{privacy}</p>
    </form>
  );
}
