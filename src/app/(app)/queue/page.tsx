import Link from "next/link";
import { getSession } from "@/lib/auth";
import { C, insights, openEnquiries } from "@/lib/db/repo";
import { sortBy, store } from "@/lib/db/store";
import { ago, day, istDayStart, showPhone, time } from "@/lib/format";
import { CONTACT, QUAL } from "@/lib/status";
import { Pill } from "@/components/Pill";
import { SourceTag } from "@/components/SourceTag";
import { SlaChip } from "@/components/SlaChip";
import { AssignCell } from "./AssignCell";

const TABS = [
  ["all", "All"], ["new", "New"], ["mine", "Mine"], ["unassigned", "Unassigned"], ["due", "Due today"], ["overdue", "Overdue"],
] as const;
type Tab = (typeof TABS)[number][0];

export const dynamic = "force-dynamic";

export default async function QueuePage({ searchParams }: { searchParams: { tab?: string; q?: string; source?: string } }) {
  const { profile, hospital, r } = await getSession();
  const tab = (TABS.some(([t]) => t === searchParams.tab) ? searchParams.tab : "all") as Tab;
  const q = (searchParams.q ?? "").trim();
  const todayStart = istDayStart(0), tomorrow = istDayStart(1), nowIso = new Date().toISOString();
  const masked = profile.role === "marketing";

  // One read of the open enquiries powers every tab and count (Firestore free plan friendly).
  const [open, todays, apptsToday, team, feed] = await Promise.all([
    openEnquiries(),
    store().query(C.enquiries, { where: [["created_at", ">=", todayStart]], orderBy: ["created_at", "desc"] }),
    store().query(C.appointments, { where: [["starts_at", ">=", todayStart], ["starts_at", "<", tomorrow]], orderBy: ["starts_at", "asc"] }),
    insights(todayStart, tomorrow),
    store().query(C.activities, { orderBy: ["created_at", "desc"], limit: 30 }),
  ]);
  const agents = r.profiles.filter((p) => p.role === "agent" && p.active !== false);
  const isNew = (e: any) => e.qualification === "new" && e.contact === "not_contacted";
  const due = (e: any) => e.next_followup_at && e.next_followup_at >= nowIso && e.next_followup_at < tomorrow;
  const over = (e: any) => e.next_followup_at && e.next_followup_at < nowIso;
  const pick: Record<Tab, (e: any) => boolean> = {
    all: () => true, new: isNew, mine: (e) => e.owner_id === profile.id, unassigned: (e) => !e.owner_id, due, overdue: over,
  };
  const counts = Object.fromEntries(TABS.map(([t]) => [t, open.filter(pick[t]).length])) as Record<Tab, number>;

  let list: any[];
  if (q) {
    // Search: open enquiries plus the most recent 300, matched on name, reference or phone digits.
    const recent = await store().query(C.enquiries, { orderBy: ["created_at", "desc"], limit: 300 });
    const pool = new Map([...recent, ...open].map((e) => [e.id, e]));
    const needle = q.toLowerCase(), digits = q.replace(/\D/g, "");
    list = Array.from(pool.values()).filter((e) =>
      String(e.name).toLowerCase().includes(needle) || String(e.ref).toLowerCase().includes(needle) || (digits.length >= 4 && String(e.phone_normalized).includes(digits)));
  } else list = open.filter(pick[tab]);
  if (searchParams.source) list = list.filter((e) => e.source === searchParams.source);
  list = tab === "overdue" || tab === "due" ? sortBy(list, "next_followup_at") : sortBy(list, "created_at", "desc");
  const rows = list.slice(0, 80).map((e) => ({
    ...e, campaigns: { name: r.name("campaigns", e.campaign_id) }, departments: { name: r.name("departments", e.department_id) },
    branches: { name: r.name("branches", e.branch_id) }, owner: { full_name: r.name("profiles", e.owner_id) },
  }));
  const error = null as { message: string } | null;
  const cToday = { count: todays.length };
  const appts = { count: apptsToday.filter((a) => a.status === "booked").length };
  const feedRows = feed.filter((a) => ["created", "appointment", "message", "call"].includes(a.type)).slice(0, 7);
  const resp = team.response;
  const canAssign = ["admin", "supervisor"].includes(profile.role);
  const firstName = profile.full_name.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#7fb800]" />Live · {day(new Date().toISOString())}</p>
          <h1 className="h1 mt-3">{greet}, {firstName}.</h1>
          <p className="mt-1.5 text-lg text-muted">
            {counts.new} new {counts.new === 1 ? "enquiry" : "enquiries"} waiting for a first call.{counts.overdue > 0 && ` ${counts.overdue} follow-ups are overdue.`}
          </p>
        </div>
        {resp?.median_min != null && (
          <div className="text-right font-mono text-[13px] text-muted">
            TEAM RESPONSE TODAY<br />
            <span className="font-display text-[28px] font-bold tracking-[-0.02em] text-ink">{Math.round(resp.median_min)} min</span>{" "}
            <span className="text-olive">{resp.within_sla_pct ?? 0}% ON TIME</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 border border-line bg-raised lg:grid-cols-4">
        {[
          ["01 / New today", cToday.count ?? 0, false],
          ["02 / Unassigned", counts.unassigned, false],
          ["03 / Overdue", counts.overdue, counts.overdue > 0],
          ["04 / Appointments today", appts.count ?? 0, false],
        ].map(([label, n, bad], i) => (
          <div key={i} className={`border-line p-5 ${i < 3 ? "lg:border-r" : ""} ${i % 2 === 0 ? "border-r lg:border-r" : ""} ${i < 2 ? "border-b lg:border-b-0" : ""} ${bad ? "bg-bad-bg" : ""}`}>
            <p className={`index ${bad ? "!text-bad" : ""}`}>{label as string}</p>
            <p className={`mt-3.5 font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] ${bad ? "text-bad" : ""}`}>{n as number}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-7">
        <section className="min-w-0 flex-[999_1_620px]">
          <div className="mb-3.5 flex flex-wrap gap-6 border-b border-line text-sm text-muted">
            {TABS.map(([t, label]) => (
              <Link
                key={t}
                href={`/queue?tab=${t}`}
                className={`pb-2.5 ${tab === t && !q ? "border-b-2 border-ink font-semibold text-ink" : ""} ${t === "overdue" ? "text-bad" : ""}`}
              >
                {label} <span className="font-mono text-xs">{counts[t]}</span>
              </Link>
            ))}
            <span className="ml-auto flex gap-3 pb-2.5 font-mono text-[11px] uppercase tracking-[0.1em]">
              {["meta", "whatsapp", "qr", "phone", "walk_in"].map((s) => (
                <Link key={s} href={`/queue?tab=${tab}${searchParams.source === s ? "" : `&source=${s}`}`} className={searchParams.source === s ? "text-ink underline" : "text-subtle hover:text-ink"}>
                  {s.replace("_", "-")}
                </Link>
              ))}
            </span>
          </div>
          {q && <p className="mb-3 text-sm text-muted">Results for “{q}” · <Link href="/queue" className="underline">clear</Link></p>}
          {error && <p className="text-sm text-bad">{error.message}</p>}
          <div className="overflow-x-auto">
            <table className="t min-w-[820px]">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "27%" }}>Patient</th>
                  <th scope="col" style={{ width: "17%" }}>Source</th>
                  <th scope="col" style={{ width: "12%" }}>Owner</th>
                  <th scope="col" style={{ width: "20%" }}>Status</th>
                  <th scope="col" style={{ width: "13%" }}>Next</th>
                  <th scope="col" style={{ width: "11%", textAlign: "right" }}>Waiting</th>
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).map((r: any) => {
                  const fresh = Date.now() - new Date(r.created_at).getTime() < 120000;
                  const overdue = r.next_followup_at && new Date(r.next_followup_at) < new Date() && r.contact !== "closed";
                  const next = !r.owner_id ? "Assign"
                    : r.contact === "not_contacted" ? "First call"
                    : r.appointment === "booked" ? "Visit booked"
                    : r.appointment === "requested" || r.appointment === "pending" ? "Book a slot"
                    : r.next_followup_at && r.contact !== "closed" ? `Call ${time(r.next_followup_at)}`
                    : r.contact === "closed" ? "—" : "Qualify";
                  return (
                    <tr key={r.id} className={`${fresh ? "arrive" : ""} hover:bg-paper`}>
                      <td style={overdue ? { boxShadow: "inset 2px 0 0 #9b2318" } : undefined}>
                        <Link href={`/enquiries/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>
                        {r.qualification === "new" && r.contact === "not_contacted" && <span className="ml-1.5 bg-lime px-1 font-mono text-[10px]">NEW</span>}
                        {r.is_duplicate && <span className="ml-1.5 border border-wait px-1 font-mono text-[10px] text-wait">DUP</span>}
                        <div className="text-xs text-subtle">
                          {[r.departments?.name, r.branches?.name].filter(Boolean).join(" · ")} · <span className="font-mono">{showPhone(r.phone, masked)}</span>
                        </div>
                      </td>
                      <td><SourceTag source={r.source} label={r.campaigns?.name} /></td>
                      <td>
                        {r.owner_id ? (
                          <span className="text-[13px]">{r.owner?.full_name}</span>
                        ) : (
                          <AssignCell id={r.id} canAssign={canAssign} canTake={profile.role === "agent"} agents={agents} />
                        )}
                      </td>
                      <td>
                        <span className="flex flex-wrap gap-1">
                          <Pill label={QUAL[r.qualification as keyof typeof QUAL][0]} tone={QUAL[r.qualification as keyof typeof QUAL][1]} />
                          <Pill label={CONTACT[r.contact as keyof typeof CONTACT][0]} tone={CONTACT[r.contact as keyof typeof CONTACT][1]} />
                        </span>
                      </td>
                      <td className="text-[13px]">{next}</td>
                      <td className="text-right">
                        <SlaChip createdAt={r.created_at} contact={r.contact} slaMinutes={hospital?.sla_minutes ?? 15} nextFollowupAt={r.next_followup_at} />
                        {!(r.contact === "not_contacted" || (r.next_followup_at && r.contact !== "closed")) && (
                          <span className="font-mono text-xs uppercase text-subtle">{ago(r.created_at)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {(rows ?? []).length === 0 && (
                  <tr><td colSpan={6} className="py-10 text-center text-muted">Nothing here. The team is on top of it.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card min-w-[240px] flex-[1_1_260px]">
          <p className="index border-b border-line px-4 py-4">Live activity</p>
          {feedRows.map((a: any) => (
            <Link key={a.id} href={`/enquiries/${a.enquiry_id}`} className="block border-b border-soft px-4 py-3.5 last:border-b-0 hover:bg-paper">
              <p className="font-mono text-[11px] uppercase text-subtle">{ago(a.created_at)}</p>
              <p className="mt-1 text-sm"><b className="font-semibold">{a.note}</b> · {a.enquiry_name}</p>
            </Link>
          ))}
        </aside>
      </div>
    </div>
  );
}
