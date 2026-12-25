import Link from "next/link";
import { Suspense } from "react";
import { getSession, roleLabel } from "@/lib/auth";
import { signOut } from "@/lib/actions";
import { Wordmark } from "@/components/Wordmark";
import { LiveRefresh } from "@/components/LiveRefresh";
import { store } from "@/lib/db/store";
import { C } from "@/lib/db/repo";
import { Nav } from "./Nav";
import { SearchBox } from "./SearchBox";
import { SimButtons } from "./SimButtons";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, hospital } = await getSession();
  const unread = await store().count(C.conversations, [["unread", ">", 0]]);
  const simulate = process.env.ALLOW_SIMULATION !== "false" && profile.role !== "marketing";
  return (
    <div className="min-h-screen">
      <LiveRefresh />
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-raised px-6 py-3.5 lg:px-8">
        <Link href="/queue" className="no-underline">
          {hospital?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hospital.logo_url} alt={hospital.name} className="h-7 w-auto" />
          ) : (
            <Wordmark />
          )}
        </Link>
        <span className="index hidden border-l border-line pl-4 md:inline">{hospital?.name ?? "No hospital"}</span>
        <Suspense fallback={<div className="h-10 flex-1" />}><SearchBox /></Suspense>
        {simulate && <SimButtons />}
        <div className="ml-auto flex items-center gap-3 text-[13px] text-muted">
          <span>
            <b className="font-semibold text-ink">{profile.full_name}</b> · {roleLabel[profile.role]}
          </span>
          <form action={signOut}><button className="underline-offset-4 hover:underline">Sign out</button></form>
        </div>
      </header>
      <div className="flex flex-col md:flex-row">
        <Nav role={profile.role} unread={unread ?? 0} />
        <main className="min-w-0 flex-1 px-6 py-8 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
