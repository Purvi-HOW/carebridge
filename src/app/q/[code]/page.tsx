import { notFound } from "next/navigation";
import { ref } from "@/lib/db/repo";
import { PatientForm } from "./PatientForm";

export const dynamic = "force-dynamic";

export default async function QrForm({ params }: { params: { code: string } }) {
  const r = await ref();
  const c = r.campaigns.find((x) => x.qr_code === params.code);
  if (!c || c.active === false) notFound();
  const depts = r.departments.map((d) => ({ id: d.id, name: d.name }));
  const h: any = r.hospital;
  return (
    <main className="mx-auto flex min-h-screen max-w-[480px] flex-col bg-paper">
      <header className="flex items-center justify-between border-b border-line bg-raised px-5 py-5">
        {h?.logo_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={h.logo_url} alt={h.name} className="h-9 w-auto" />
          : <span className="font-display text-[17px] font-bold leading-tight tracking-[-0.02em]">{h?.name}</span>}
      </header>
      <PatientForm
        code={params.code}
        place={[c.name, r.name("branches", c.branch_id)].filter(Boolean).join(" · ")}
        departments={depts}
        fixedDepartment={c.department_id}
        privacy={c.privacy_text ?? "We use your details only to arrange your visit."}
      />
      <footer className="mt-auto flex justify-between border-t border-line px-5 py-3.5">
        <span className="index">Powered by</span>
        <span className="font-display text-xs font-extrabold uppercase tracking-[-0.01em]">CareBridge<sup className="text-[7px] text-olive">®</sup></span>
      </footer>
    </main>
  );
}
