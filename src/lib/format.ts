const TZ = "Asia/Kolkata";

export function maskPhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.length < 6) return p;
  const last = d.slice(-4);
  const first = d.slice(-10, -8);
  return `+91 ${first}•••• ${last}`;
}

export function showPhone(p: string, masked: boolean) {
  return masked ? maskPhone(p) : p;
}

export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function overdueBy(iso: string, now = Date.now()) {
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  return m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
}

export const time = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
export const day = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
export const dayTime = (iso: string) => `${day(iso)}, ${time(iso)}`;
export const inr = (n: number) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);

/** Start of "today" in IST, as an ISO string. */
export function istDayStart(offsetDays = 0) {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: TZ }));
  const diff = now.getTime() - ist.getTime();
  ist.setHours(0, 0, 0, 0);
  ist.setDate(ist.getDate() + offsetDays);
  return new Date(ist.getTime() + diff).toISOString();
}
