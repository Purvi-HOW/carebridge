import { LoginForm } from "./LoginForm";
import { Wordmark } from "@/components/Wordmark";
import { PreviewLogin } from "./PreviewLogin";
import { isPreview } from "@/lib/preview/flag";

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const demo = process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true";
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-ink p-10 text-paper lg:p-16">
        <span className="font-display text-[22px] font-extrabold uppercase tracking-[-0.02em]">
          CareBridge<sup className="ml-0.5 text-[10px] text-lime">®</sup>
        </span>
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] text-[#95989f]">
            <span className="h-2 w-2 rounded-full bg-lime" /> Patient enquiries, traced
          </p>
          <p className="mt-6 font-display text-[64px] font-extrabold leading-[0.9] tracking-[-0.045em] lg:text-[96px]">Enquired.</p>
          <p className="pl-8 font-display text-[64px] font-extrabold leading-[0.9] tracking-[-0.045em] text-transparent [-webkit-text-stroke:1.5px_#f2f2ee] lg:text-[96px]">Booked.</p>
          <p className="pl-16 font-display text-[64px] font-extrabold leading-[0.9] tracking-[-0.045em] text-lime lg:text-[96px]">Attended.</p>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7e8188]">Built by Workframe Ventures</p>
      </section>
      <section className="flex items-center justify-center p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden"><Wordmark /></div>
          <h1 className="h1 mt-6 lg:mt-0">Sign in.</h1>
          {!isPreview() && <p className="mt-2 text-muted">Use the email your hospital admin set up for you.</p>}
          {searchParams.error === "no-profile" && (
            <p className="mt-4 border border-bad bg-bad-bg p-3 text-sm text-bad">This login has no staff profile yet. Ask your admin to add you.</p>
          )}
          {isPreview() ? <PreviewLogin /> : <LoginForm next={searchParams.next ?? "/queue"} />}
          {demo && !isPreview() && (
            <div className="mt-10 border-t border-line pt-6">
              <p className="index">Demo logins · password in the setup guide</p>
              <ul className="mt-3 space-y-1 font-mono text-[12px] text-muted">
                <li>admin@demo.carebridge.in · Admin</li>
                <li>meera@demo.carebridge.in · Supervisor</li>
                <li>priya@demo.carebridge.in · Agent</li>
                <li>kiran@demo.carebridge.in · Front desk</li>
                <li>vikram@demo.carebridge.in · Marketing</li>
              </ul>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
