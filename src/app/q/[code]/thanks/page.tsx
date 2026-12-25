import Link from "next/link";

export default function Thanks({ params, searchParams }: { params: { code: string }; searchParams: { ref?: string; name?: string } }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-[480px] flex-col bg-paper px-5 pt-12">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-subtle"><span className="h-2 w-2 rounded-full bg-lime outline outline-1 outline-[#7fb800]" />Request received</p>
      <h1 className="mt-4 font-display text-[56px] font-extrabold leading-[0.9] tracking-[-0.045em]">Thank you{searchParams.name ? `, ${searchParams.name.slice(0, 30)}` : ""}.</h1>
      <p className="mt-5 text-[17px] leading-relaxed text-muted">Our team will call you within <b className="text-ink">30 minutes</b> to confirm a time that suits you.</p>
      {searchParams.ref && (
        <div className="mt-7 border border-line bg-raised px-4 py-3.5">
          <p className="index">Your reference</p>
          <p className="mt-1 font-mono text-base">{searchParams.ref.slice(0, 20)}</p>
        </div>
      )}
      <div className="mt-7 border-t border-ink">
        <Link href={`/q/${params.code}`} className="flex items-center justify-between border-b border-line py-4">
          <span><span className="index block">01</span><span className="font-display text-lg font-semibold">Submit another request</span></span><span aria-hidden>→</span>
        </Link>
      </div>
      <footer className="mt-auto flex justify-between border-t border-line py-3.5">
        <span className="index">Powered by</span>
        <span className="font-display text-xs font-extrabold uppercase">CareBridge<sup className="text-[7px] text-olive">®</sup></span>
      </footer>
    </main>
  );
}
