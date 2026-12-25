import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { insights } from "@/lib/db/repo";
import { inr, istDayStart } from "@/lib/format";
import { SOURCE } from "@/lib/status";

export const dynamic = "force-dynamic";

const SRC_FILL: Record<string, string> = { meta: "#0b0d13", qr: "#bff749", whatsapp: "#62656c", phone: "#b8b9b7", walk_in: "#f2f2ee" };

export default async function InsightsPage({ searchParams }: { searchParams: { range?: string; branch?: string; dept?: string } }) {
  const { r } = await requireRole(["admin", "supervisor", "marketing"]);
  const days = [7, 30, 90].includes(Number(searchParams.range)) ? Number(searchParams.range) : 30;
  const from = istDayStart(-(days - 1)), to = istDayStart(1);
  const prevFrom = istDayStart(-(2 * days - 1));
  const [cur, prev] = await Promise.all([
    insights(from, to, searchParams.branch || null, searchParams.dept || null),
    insights(prevFrom, from, searchParams.branch || null, searchParams.dept || null),
  ]);
  const branches = r.branches, depts = r.departments;
  const error = null as { message: string } | null;
  if (error) return <p className="text-bad">{error.message}</p>;
  const d: any = cur;
  const t = d.totals;
  const rate = t.enquiries ? Math.round((100 * t.attended) / t.enquiries) : 0;
  const prevRate = (prev as any)?.totals?.enquiries ? Math.round((100 * (prev as any).totals.attended) / (prev as any).totals.enquiries) : null;
  const pct = (n: number) => (t.enquiries ? Math.round((100 * n) / t.enquiries) : 0);
  const costPerVisit = t.attended ? Math.round(Number(t.spend) / t.attended) : null;
  const href = (p: Record<string, string | undefined>) => {
    const s = new URLSearchParams({ range: String(days), ...(searchParams.branch ? { branch: searchParams.branch } : {}), ...(searchParams.dept ? { dept: searchParams.dept } : {}) });
    Object.entries(p).forEach(([k, v]) => (v ? s.set(k, v) : s.delete(k)));
    return `/insights?${s}`;
  };
  const sources = (d.sources as any[]).map((s) => ({ ...s, share: pct(s.enquiries), rate: s.enquiries ? Math.round((100 * s.attended) / s.enquiries) : 0 }));
  const bestQr = sources.find((s) => s.source === "qr");
  const meta = sources.find((s) => s.source === "meta");
  const lost = t.valid - t.booked;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">05 / Insights</p>
        <div className="flex flex-wrap border border-line bg-raised font-mono text-xs uppercase">
          {[7, 30, 90].map((r) => <Link key={r} href={href({ range: String(r) })} className={`border-r border-line px-3.5 py-2.5 ${days === r ? "bg-ink text-paper" : "hover:bg-paper"}`}>{r} days</Link>)}
          <form className="flex" action="/insights">
            <input type="hidden" name="range" value={days} />
            <label className="sr-only" htmlFor="ib">Branch</label>
            <select id="ib" name="branch" defaultValue={searchParams.branch ?? ""} className="border-r border-line bg-transparent px-2 uppercase"><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <label className="sr-only" htmlFor="idp">Department</label>
            <select id="idp" name="dept" defaultValue={searchParams.dept ?? ""} className="border-r border-line bg-transparent px-2 uppercase"><option value="">All departments</option>{depts.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <button className="px-3.5 hover:bg-paper">Apply</button>
          </form>
        </div>
      </div>

      <section className="flex flex-wrap items-end justify-between gap-10">
        <div aria-hidden className="font-display font-extrabold uppercase leading-[0.88] tracking-[-0.045em] text-[64px] sm:text-[96px] xl:text-[112px]">
          <p>Enquired.</p>
          <p className="pl-8 text-transparent [-webkit-text-stroke:1.5px_#0b0d13] sm:pl-12">Booked.</p>
          <p className="pl-16 text-olive sm:pl-24">Attended.</p>
        </div>
        <div className="max-w-[420px] pb-2">
          <h1 className="font-display text-[32px] font-bold leading-[1.1] tracking-[-0.028em]">{rate}% of enquiries became hospital visits.</h1>
          {prevRate !== null && <p className="font-display text-[32px] leading-[1.1] tracking-[-0.028em] text-muted">{rate >= prevRate ? "Up" : "Down"} from {prevRate}% the {days} days before.</p>}
        </div>
      </section>

      <div className="grid grid-cols-2 border border-line bg-raised lg:grid-cols-4">
        {[
          ["01 / Enquiries", t.enquiries, `${t.junk} junk`],
          ["02 / Booked", t.booked, `${pct(t.booked)}% of enquiries`],
          ["03 / Attended", t.attended, t.booked ? `${Math.round((100 * t.attended) / t.booked)}% show-up rate` : "—"],
          ["04 / Cost per visit", costPerVisit !== null ? inr(costPerVisit) : "—", `${inr(Number(t.spend))} spend`],
        ].map(([l, v, s], i) => (
          <div key={i} className={`border-line p-6 ${i % 2 === 0 ? "border-r" : "lg:border-r"} ${i < 2 ? "border-b lg:border-b-0" : ""} ${i === 3 ? "lg:border-r-0" : ""}`} title={i === 2 ? "Patients the front desk marked Attended" : undefined}>
            <p className="index">{l}</p>
            <p className="mt-4 font-display text-[52px] font-extrabold leading-none tracking-[-0.04em]">{v}</p>
            <p className="mt-2 font-mono text-xs uppercase text-subtle">{s}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-7">
        <section className="card min-w-0 flex-[3_1_480px] p-6">
          <p className="index">06 / The funnel</p>
          <h2 className="h2 mt-2">Where enquiries drop off.</h2>
          <div className="mt-6 flex flex-col gap-2.5">
            {[
              ["Enquiries", t.enquiries, "#0b0d13", "#f2f2ee"],
              ["Valid", t.valid, "#4a4d55", "#f2f2ee"],
              ["Booked", t.booked, "#4a6400", "#f2f2ee"],
              ["Attended", t.attended, "#bff749", "#0b0d13"],
            ].map(([l, n, bg, fg]) => (
              <div key={l as string} className="grid grid-cols-[96px_1fr_52px] items-center gap-3.5">
                <span className="font-semibold">{l}</span>
                <div className="bg-[#ecece8]"><div className="h-9 px-3 font-mono text-[13px] leading-9" style={{ width: `${Math.max(pct(n as number), 6)}%`, background: bg as string, color: fg as string }}>{n}</div></div>
                <span className="text-right font-mono text-[13px]">{pct(n as number)}%</span>
              </div>
            ))}
          </div>
          {lost > 0 && <p className="mt-5 max-w-[640px] border-t border-soft pt-4 text-sm text-muted"><b className="text-ink">{lost} valid enquiries never got an appointment.</b> {t.overdue} follow-ups are overdue right now.</p>}
        </section>

        <section className="card min-w-0 flex-[2_1_340px] p-6">
          <p className="index">07 / Sources</p>
          <h2 className="h2 mt-2">{bestQr && meta && bestQr.rate > meta.rate ? "Meta brings volume. QR brings visits." : "Where enquiries come from."}</h2>
          <div className="mt-6 flex h-9 border border-ink">
            {sources.map((s) => <div key={s.source} title={`${SOURCE[s.source as keyof typeof SOURCE][1]} ${s.share}%`} className="border-r border-ink last:border-r-0" style={{ width: `${s.share}%`, background: SRC_FILL[s.source] }} />)}
          </div>
          <ul className="mt-4 text-sm">
            {sources.map((s) => (
              <li key={s.source} className="grid grid-cols-[14px_1fr_48px_96px] items-center gap-2.5 border-b border-soft py-2.5 last:border-b-0">
                <span className="h-3 w-3 border border-ink" style={{ background: SRC_FILL[s.source] }} />
                {SOURCE[s.source as keyof typeof SOURCE][1]}
                <span className="text-right font-mono">{s.share}%</span>
                <span className={`text-right font-mono text-xs ${s.source === bestQr?.source ? "text-ok" : "text-subtle"}`}>{s.rate}% ATTEND</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-7">
        <section className="card min-w-0 flex-[3_1_520px]">
          <p className="index px-6 pb-1 pt-5">08 / Campaigns</p>
          <div className="overflow-x-auto">
            <table className="t min-w-[600px] !border-0">
              <thead><tr>
                <th scope="col" style={{ width: "32%" }}>Campaign</th><th scope="col" style={{ width: "11%", textAlign: "right" }}>Leads</th><th scope="col" style={{ width: "11%", textAlign: "right" }}>Valid</th>
                <th scope="col" style={{ width: "12%", textAlign: "right" }}>Booked</th><th scope="col" style={{ width: "14%", textAlign: "right" }}>Attended</th><th scope="col" style={{ width: "20%", textAlign: "right" }}>Cost / visit</th>
              </tr></thead>
              <tbody>
                {(d.campaigns as any[]).map((c) => (
                  <tr key={c.id}>
                    <td><span className="font-display text-[15px] font-semibold">{c.name}</span><span className="block font-mono text-[11px] uppercase tracking-[0.1em] text-subtle">{SOURCE[c.source as keyof typeof SOURCE][1]}</span></td>
                    <td className="text-right font-mono">{c.leads}</td><td className="text-right font-mono">{c.valid}</td><td className="text-right font-mono">{c.booked}</td>
                    <td className="text-right font-mono font-medium">{c.attended}</td>
                    <td className="text-right font-mono">{c.cost_per_visit ? inr(c.cost_per_visit) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card min-w-0 flex-[2_1_320px]">
          <p className="index border-b border-line px-6 py-5">09 / Team</p>
          {(d.agents as any[]).map((a, i) => (
            <div key={a.id} className="grid grid-cols-[28px_1fr_auto] items-center gap-3 border-b border-soft px-6 py-3.5 last:border-b-0">
              <span className="font-mono text-[11px] text-subtle">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <p className="font-display text-base font-semibold">{a.full_name}</p>
                <p className="font-mono text-xs uppercase text-subtle">{a.median_response_min ?? "—"}M RESPONSE · {a.booked} BOOKED</p>
              </div>
              {a.overdue > 0 ? <span className="bg-bad-bg px-1.5 py-0.5 font-mono text-[11px] text-bad">{a.overdue} OVERDUE</span> : i === 0 ? <span className="bg-lime px-1.5 py-0.5 font-mono text-[11px]">TOP</span> : <span />}
            </div>
          ))}
          <div className="border-t border-line px-6 py-4">
            <p className="index">Response time</p>
            <p className="mt-1 text-sm">Median <b>{d.response?.median_min != null ? Math.round(d.response.median_min) : "—"} min</b> · {d.response?.within_sla_pct ?? 0}% contacted within {d.response?.sla_minutes} min</p>
          </div>
          {(d.junk_reasons as any[]).length > 0 && (
            <div className="border-t border-line px-6 py-4">
              <p className="index">Junk and not-qualified reasons</p>
              <ul className="mt-2 space-y-1 text-sm">{(d.junk_reasons as any[]).map((r) => <li key={r.reason} className="flex justify-between"><span>{r.reason}</span><span className="font-mono">{r.n}</span></li>)}</ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
