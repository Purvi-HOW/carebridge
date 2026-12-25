import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <p className="eyebrow">404</p>
      <h1 className="h1 mt-3">Not here.</h1>
      <p className="mt-2 text-muted">This page or QR code doesn&apos;t exist, or it was paused.</p>
      <Link href="/" className="btn mt-6">Go to CareBridge →</Link>
    </main>
  );
}
