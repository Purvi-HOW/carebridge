import { requireRole } from "@/lib/auth";
import { C } from "@/lib/db/repo";
import { store } from "@/lib/db/store";
import { ActionButton } from "@/components/ActionButton";
import { toggleCampaign } from "@/lib/actions";
import { NewQrForm } from "./NewQrForm";

export const dynamic = "force-dynamic";

export default async function QrPage() {
  const { profile, r } = await requireRole(["admin", "marketing", "supervisor"]);
  const qrCamps = r.campaigns.filter((c) => c.source === "qr");
  const counts = await Promise.all(qrCamps.map((c) => store().count(C.enquiries, [["campaign_id", "==", c.id]])));
  const qrs = qrCamps.map((c, i) => ({ ...c, branches: { name: r.name("branches", c.branch_id) }, departments: { name: r.name("departments", c.department_id) }, enquiries: [{ count: counts[i] }] }));
  const branches = r.branches.map((b) => ({ id: b.id, name: b.name }));
  const depts = r.departments.map((d) => ({ id: d.id, name: d.name }));
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const canEdit = profile.role === "admin" || profile.role === "marketing";
  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="eyebrow">04 / Trackable entry points</p>
        <h1 className="h1 mt-3">QR codes.</h1>
        <p className="mt-1.5 max-w-[640px] text-lg text-muted">Each QR knows its branch, department and campaign, so every submission is traced back to where it was scanned.</p>
      </div>
      <div className="grid gap-px border border-line bg-line md:grid-cols-2 xl:grid-cols-3">
        {qrs.map((q: any) => {
          const url = `${app}/q/${q.qr_code}`;
          return (
            <article key={q.id} className={`flex flex-col gap-4 bg-raised p-6 ${q.active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em]">{q.name}</h2>
                  <p className="index mt-1">{[q.branches?.name, q.departments?.name].filter(Boolean).join(" · ")}</p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr/${q.qr_code}/image`} alt={`QR code for ${q.name}`} width={96} height={96} className="border border-line" />
              </div>
              <div className="grid grid-cols-2 border-y border-soft py-3 text-sm">
                <div><p className="index">Submissions</p><p className="mt-1 font-display text-3xl font-extrabold tracking-[-0.04em]">{q.enquiries?.[0]?.count ?? 0}</p></div>
                <div><p className="index">Spend</p><p className="mt-1 font-mono">₹{Number(q.spend_inr).toLocaleString("en-IN")}</p></div>
              </div>
              <p className="break-all font-mono text-[12px] text-muted">{url}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                <a className="btn btn-sm" href={`/q/${q.qr_code}`} target="_blank" rel="noreferrer">Preview form ↗</a>
                <a className="btn btn-sm" href={`/api/qr/${q.qr_code}/image?size=1024&download=1`}>Download PNG</a>
                {canEdit && <ActionButton className="btn btn-sm btn-quiet" action={toggleCampaign.bind(null, q.id, !q.active)}>{q.active ? "Pause" : "Resume"}</ActionButton>}
              </div>
            </article>
          );
        })}
      </div>
      {canEdit && (
        <section className="card max-w-2xl p-6">
          <p className="index">New QR point</p>
          <NewQrForm branches={branches} departments={depts} />
        </section>
      )}
    </div>
  );
}
