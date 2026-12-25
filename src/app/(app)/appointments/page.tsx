import Link from "next/link";
import { getSession, canWork } from "@/lib/auth";
import { C } from "@/lib/db/repo";
import { sortBy, store } from "@/lib/db/store";
import { dayTime, istDayStart, time } from "@/lib/format";
import { APPT } from "@/lib/status";
import { ActionButton } from "@/components/ActionButton";
import { setAppointmentStatus } from "@/lib/actions";

export const dynamic = "force-dynamic";

const COLS = ["requested", "pending", "booked", "attended", "no_show", "cancelled"] as const;

export default async function AppointmentsPage({ searchParams }: { searchParams: { day?: string } }) {
  const { profile, r } = await getSession();
  const range = searchParams.day ?? "today";
  const from = range === "tomorrow" ? istDayStart(1) : range === "yesterday" ? istDayStart(-1) : istDayStart(0);
  const to = range === "tomorrow" ? istDayStart(2) : range === "yesterday" ? istDayStart(0) : range === "week" ? istDayStart(7) : istDayStart(1);

  const [scheduled, open] = await Promise.all([
    store().query(C.appointments, { where: [["starts_at", ">=", from], ["starts_at", "<", to]], orderBy: ["starts_at", "asc"] }),
    store().query(C.appointments, { where: [["status", "in", ["requested", "pending", "rescheduled"]]] }),
  ]);
  const seen = new Set<string>();
  const cards = [...sortBy(open, "created_at", "desc").slice(0, 50), ...scheduled]
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .map((c) => ({ ...c, enquiries: { name: c.enquiry_name, ref: c.enquiry_ref }, doctors: { name: r.name("doctors", c.doctor_id) }, branches: { name: r.name("branches", c.branch_id) }, slots: c.starts_at ? { starts_at: c.starts_at } : null })) as any[];
  const by = (s: string) => cards.filter((c) => (s === "pending" ? c.status === "pending" || c.status === "rescheduled" : c.status === s))
    .sort((a, b) => (a.slots?.starts_at ?? a.created_at).localeCompare(b.slots?.starts_at ?? b.created_at));
  const edit = canWork(profile.role);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">03 / Front desk</p>
          <h1 className="h1 mt-3">Appointments.</h1>
        </div>
        <div className="flex border border-line bg-raised font-mono text-xs uppercase">
          {[["yesterday", "Yesterday"], ["today", "Today"], ["tomorrow", "Tomorrow"], ["week", "Next 7 days"]].map(([k, l]) => (
            <Link key={k} href={`/appointments?day=${k}`} className={`border-r border-line px-3.5 py-2.5 last:border-r-0 ${range === k ? "bg-ink text-paper" : "hover:bg-paper"}`}>{l}</Link>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted">Requested and pending requests show regardless of date. Booked, attended, no-show and cancelled follow the day you pick.</p>
      <div className="grid gap-4 overflow-x-auto md:grid-cols-3 xl:grid-cols-6">
        {COLS.map((col) => {
          const list = by(col);
          return (
            <section key={col} className="min-w-[200px]">
              <p className="index flex justify-between border-b border-ink pb-2"><span>{APPT[col][0]}</span><span>{list.length}</span></p>
              <div className="mt-3 flex flex-col gap-2.5">
                {list.map((c) => (
                  <article key={c.id} className="card p-3.5">
                    <Link href={`/enquiries/${c.enquiry_id}`} className="font-semibold hover:underline">{c.enquiries?.name}</Link>
                    <p className="mt-0.5 text-[13px] text-muted">{c.doctors?.name ?? "Any doctor"}{c.branches?.name ? ` · ${c.branches.name}` : ""}</p>
                    <p className="mt-1 font-mono text-[12px] uppercase">{c.slots?.starts_at ? (range === "today" ? time(c.slots.starts_at) : dayTime(c.slots.starts_at)) : c.status === "rescheduled" ? "Needs a new slot" : "No slot yet"}</p>
                    {edit && c.status === "booked" && (
                      <div className="mt-2.5 flex gap-1.5">
                        <ActionButton className="btn btn-sm btn-primary" action={setAppointmentStatus.bind(null, c.id, "attended")}>Attended</ActionButton>
                        <ActionButton className="btn btn-sm" action={setAppointmentStatus.bind(null, c.id, "no_show")}>No-show</ActionButton>
                      </div>
                    )}
                    {edit && (c.status === "requested" || c.status === "pending" || c.status === "rescheduled") && (
                      <Link href={`/enquiries/${c.enquiry_id}`} className="mt-2 inline-block text-[13px] font-semibold">Pick a slot →</Link>
                    )}
                  </article>
                ))}
                {list.length === 0 && <p className="text-[13px] text-subtle">—</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
