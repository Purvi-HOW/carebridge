import { requireRole, roleLabel } from "@/lib/auth";
import { C } from "@/lib/db/repo";
import { sortBy, store } from "@/lib/db/store";
import { assistantProvider } from "@/lib/ai/assistant";
import { ago } from "@/lib/format";
import { ActionButton } from "@/components/ActionButton";
import { resetDemo } from "@/lib/actions";
import { HospitalForm, MetaCampaignForm } from "./forms";
import type { Role } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { hospital, r } = await requireRole(["admin"]);
  const eventsRows = await store().query(C.events, { orderBy: ["created_at", "desc"], limit: 12 });
  const ROLE_ORDER = ["admin", "supervisor", "agent", "front_desk", "marketing"];
  const team = { data: [...r.profiles].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)) };
  const branches = { data: r.branches.map((b) => ({ id: b.id, name: b.name })) };
  const depts = { data: r.departments.map((d) => ({ id: d.id, name: d.name })) };
  const docs = { data: r.doctors.map((d) => ({ ...d, departments: { name: r.name("departments", d.department_id) }, branches: { name: r.name("branches", d.branch_id) } })) };
  const rules = { data: r.rules };
  const reasons = { data: sortBy(r.reasons, "kind") };
  const events = { data: eventsRows };
  const metaCamps = { data: sortBy(r.campaigns.filter((c) => c.source === "meta"), "name").map((c) => ({ ...c, departments: { name: r.name("departments", c.department_id) } })) };
  const ai = assistantProvider();
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "https://your-app.vercel.app";
  const metaLive = process.env.META_MODE === "live", waLive = process.env.WHATSAPP_MODE === "live";
  const health = [
    ["Meta lead ads", metaLive ? "Live" : "Simulated", metaLive && !process.env.META_PAGE_ACCESS_TOKEN ? "Missing META_PAGE_ACCESS_TOKEN" : null, `${app}/api/webhooks/meta`],
    ["WhatsApp Cloud API", waLive ? "Live" : "Simulated", waLive && !process.env.WHATSAPP_TOKEN ? "Missing WHATSAPP_TOKEN" : null, `${app}/api/webhooks/whatsapp`],
    ["WhatsApp assistant (Groq)", ai === "groq" ? (hospital.ai_enabled === false ? "Off" : "Live") : ai === "demo" ? "Demo replies" : "Off", null, ai === "groq" ? `Model ${process.env.GROQ_MODEL || "openai/gpt-oss-120b"}, backup ${process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b"}` : "Add GROQ_API_KEY to use real AI replies"],
    ["Hospital scheduling (HIS)", "Sample slots", null, "Connect later through an adapter"],
  ];

  const Section = ({ n, title, children }: { n: string; title: string; children: React.ReactNode }) => (
    <section className="grid gap-6 border-t border-line pt-8 lg:grid-cols-[200px_1fr]">
      <p className="index">{n} / {title}</p>
      <div className="min-w-0">{children}</div>
    </section>
  );

  return (
    <div className="flex max-w-[1120px] flex-col gap-10">
      <div>
        <p className="eyebrow">06 / Hospital configuration</p>
        <h1 className="h1 mt-3">Admin.</h1>
      </div>

      <Section n="01" title="Hospital">
        <HospitalForm hospital={hospital} />
      </Section>

      <Section n="02" title="Integrations">
        <div className="grid gap-px border border-line bg-line">
          {health.map(([name, mode, problem, url]) => (
            <div key={name as string} className="grid gap-2 bg-raised p-4 sm:grid-cols-[220px_140px_1fr]">
              <b>{name}</b>
              <span className={`font-mono text-xs uppercase ${problem ? "text-bad" : mode === "Live" ? "text-ok" : "text-subtle"}`}>● {problem ?? mode}</span>
              <span className="break-all font-mono text-xs text-muted">{url}</span>
            </div>
          ))}
        </div>
        <p className="mt-6 index">Recent events</p>
        <table className="t mt-2">
          <thead><tr><th scope="col" style={{ width: "18%" }}>When</th><th scope="col" style={{ width: "16%" }}>Provider</th><th scope="col" style={{ width: "28%" }}>Event</th><th scope="col" style={{ width: "38%" }}>Result</th></tr></thead>
          <tbody>
            {(events.data ?? []).map((e: any) => (
              <tr key={e.id}>
                <td className="font-mono text-xs uppercase text-subtle">{ago(e.created_at)}</td>
                <td className="font-mono text-xs uppercase">{e.provider}</td>
                <td className="font-mono text-xs">{e.kind}</td>
                <td className={`text-[13px] ${e.status === "failed" ? "text-bad" : e.status === "ok" ? "text-ok" : "text-muted"}`}>{e.status === "failed" ? e.error : e.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section n="03" title="Meta campaigns">
        <p className="mb-3 max-w-[640px] text-sm text-muted">Map each Meta lead form ID to a department and branch, so incoming leads are tagged and routed. Add spend to see cost per attended visit.</p>
        <table className="t">
          <thead><tr><th scope="col" style={{ width: "34%" }}>Campaign</th><th scope="col" style={{ width: "30%" }}>Form ID</th><th scope="col" style={{ width: "18%" }}>Department</th><th scope="col" style={{ width: "18%", textAlign: "right" }}>Spend</th></tr></thead>
          <tbody>{(metaCamps.data ?? []).map((c: any) => (
            <tr key={c.id}><td className="font-semibold">{c.name}</td><td className="font-mono text-xs">{c.external_id ?? "—"}</td><td>{c.departments?.name ?? "—"}</td><td className="text-right font-mono">₹{Number(c.spend_inr).toLocaleString("en-IN")}</td></tr>
          ))}</tbody>
        </table>
        <MetaCampaignForm branches={branches.data ?? []} departments={depts.data ?? []} />
      </Section>

      <Section n="04" title="Team">
        <table className="t">
          <thead><tr><th scope="col" style={{ width: "28%" }}>Name</th><th scope="col" style={{ width: "34%" }}>Email</th><th scope="col" style={{ width: "18%" }}>Role</th><th scope="col" style={{ width: "20%" }}>Team</th></tr></thead>
          <tbody>{(team.data ?? []).map((p: any) => (
            <tr key={p.id}><td className="font-semibold">{p.full_name}</td><td className="font-mono text-xs">{p.email}</td><td>{roleLabel[p.role as Role]}</td><td>{p.team ?? "—"}</td></tr>
          ))}</tbody>
        </table>
        <p className="mt-2 text-xs text-muted">Add staff in Firebase console → Authentication → Add user, then add their profile with <code>npm run add-staff</code> (see the setup guide).</p>
      </Section>

      <Section n="05" title="Routing">
        <ul className="border border-line bg-raised">
          {(rules.data ?? []).map((r: any) => (
            <li key={r.id} className="flex justify-between border-b border-soft px-4 py-3 text-sm last:border-b-0">
              <span><span className="mr-3 font-mono text-xs text-subtle">P{r.priority}</span>{r.name}</span>
              <span className={`font-mono text-xs uppercase ${r.active ? "text-ok" : "text-subtle"}`}>{r.active ? "On" : "Off"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">New enquiries go to the agent on the matching team with the fewest open enquiries.</p>
      </Section>

      <Section n="06" title="Branches, departments, doctors">
        <div className="grid gap-6 md:grid-cols-3">
          <div><p className="index mb-2">Branches</p><ul className="space-y-1 text-sm">{branches.data.map((b) => <li key={b.id}>{b.name}</li>)}</ul></div>
          <div><p className="index mb-2">Departments</p><ul className="space-y-1 text-sm">{depts.data.map((b) => <li key={b.id}>{b.name}</li>)}</ul></div>
          <div><p className="index mb-2">Doctors</p><ul className="space-y-1 text-sm">{(docs.data ?? []).map((d: any) => <li key={d.id}>{d.name} <span className="text-subtle">· {d.departments?.name}, {d.branches?.name}</span></li>)}</ul></div>
        </div>
      </Section>

      <Section n="07" title="Reason codes">
        <div className="flex flex-wrap gap-2">{(reasons.data ?? []).map((r: any) => <span key={r.kind + r.label} className="border border-line bg-raised px-2 py-1 text-[13px]"><span className="mr-1.5 font-mono text-[10px] uppercase text-subtle">{r.kind.replace("_", " ")}</span>{r.label}</span>)}</div>
      </Section>

      <Section n="08" title="Demo">
        <p className="mb-3 max-w-[640px] text-sm text-muted">Put every enquiry, appointment and message back to the starting position. Do this before each hospital meeting. Staff logins are kept.</p>
        <ActionButton className="btn border-bad text-bad hover:bg-bad hover:text-paper" confirm="Reset all demo data? This can't be undone." action={resetDemo}>Reset demo data</ActionButton>
      </Section>
    </div>
  );
}
