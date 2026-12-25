import Link from "next/link";
import { getSession, canWork } from "@/lib/auth";
import { C, messagesFor } from "@/lib/db/repo";
import { store } from "@/lib/db/store";
import { ago, showPhone } from "@/lib/format";
import { WhatsAppPanel } from "../enquiries/[id]/parts";
import { MarkRead } from "./MarkRead";

export const dynamic = "force-dynamic";

export default async function InboxPage({ searchParams }: { searchParams: { c?: string; filter?: string } }) {
  const { profile } = await getSession();
  let convs = await store().query(C.conversations, { orderBy: ["last_message_at", "desc"], limit: 60 });
  if (searchParams.filter === "mine") convs = convs.filter((c) => c.assigned_to === profile.id);
  if (searchParams.filter === "unread") convs = convs.filter((c) => c.unread > 0);
  if (searchParams.filter === "assistant") convs = convs.filter((c) => !c.ai_paused);
  const list = convs.map((c: any) => ({
    ...c, enquiries: { name: c.enquiry_name, phone: c.enquiry_phone, ref: c.enquiry_ref },
    last: { body: c.last_body, direction: c.last_direction }, failed: !!c.has_failed,
  }));
  const activeId = searchParams.c ?? list[0]?.id;
  const active = list.find((c: any) => c.id === activeId);

  let thread: any[] = [];
  let optIn = false;
  if (active) {
    const [msgs, e] = await Promise.all([messagesFor(active.id), store().get(C.enquiries, active.enquiry_id)]);
    thread = msgs;
    optIn = !!e?.whatsapp_opt_in;
  }
  const masked = profile.role === "marketing";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">02 / Shared inbox</p>
        <h1 className="h1 mt-3">WhatsApp.</h1>
      </div>
      <div className="flex gap-5 border-b border-line text-sm text-muted">
        {[["", "All"], ["mine", "Mine"], ["unread", "Unread"], ["assistant", "Assistant handling"]].map(([f, l]) => (
          <Link key={f} href={`/inbox${f ? `?filter=${f}` : ""}`} className={`pb-2.5 ${(searchParams.filter ?? "") === f ? "border-b-2 border-ink font-semibold text-ink" : ""}`}>{l}</Link>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <ul className="card max-h-[70vh] overflow-y-auto">
          {list.length === 0 && <li className="p-5 text-sm text-muted">No conversations yet. Use “+ WhatsApp message” to simulate one.</li>}
          {list.map((c: any) => (
            <li key={c.id}>
              <Link href={`/inbox?c=${c.id}${searchParams.filter ? `&filter=${searchParams.filter}` : ""}`}
                className={`block border-b border-soft px-4 py-3.5 ${c.id === activeId ? "bg-paper" : "hover:bg-paper"}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{c.enquiries?.name}</span>
                  <span className="shrink-0 font-mono text-[11px] uppercase text-subtle">{ago(c.last_message_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-muted">{c.last?.direction === "outbound" ? "You: " : ""}{c.last?.body}</p>
                <div className="mt-1 flex gap-2">
                  {c.unread > 0 && <span className="bg-lime px-1.5 font-mono text-[10px]">{c.unread} NEW</span>}
                  {c.failed && <span className="bg-bad-bg px-1.5 font-mono text-[10px] text-bad">FAILED</span>}
                  {!c.ai_paused && <span className="border border-olive px-1.5 font-mono text-[10px] text-olive">AI</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {active ? (
          <div className="flex flex-col gap-3">
            <MarkRead id={active.id} unread={active.unread} />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-xl font-bold tracking-[-0.02em]">{active.enquiries?.name} <span className="font-mono text-sm font-normal text-subtle">{showPhone(active.enquiries?.phone ?? "", masked)}</span></p>
              <Link href={`/enquiries/${active.enquiry_id}`} className="text-sm font-semibold underline-offset-4 hover:underline">Open enquiry {active.enquiries?.ref} →</Link>
            </div>
            <WhatsAppPanel enquiryId={active.enquiry_id} phone={active.enquiries?.phone ?? ""} optIn={optIn} canSend={canWork(profile.role)} messages={thread} conversationId={active.id} aiPaused={!!active.ai_paused} simulate={process.env.ALLOW_SIMULATION !== "false"} />
          </div>
        ) : (
          <div className="card p-8 text-muted">Pick a conversation.</div>
        )}
      </div>
    </div>
  );
}
