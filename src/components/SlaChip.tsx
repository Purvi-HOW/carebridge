"use client";
import { useEffect, useState } from "react";

/** Live waiting timer: neutral, then amber in the last 5 minutes, then red once past the SLA. */
export function SlaChip(props: {
  createdAt: string;
  contact: string;
  slaMinutes: number;
  nextFollowupAt: string | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setInterval(() => setNow(Date.now()), reduce ? 60000 : 1000);
    return () => clearInterval(t);
  }, []);

  const base = "inline-block whitespace-nowrap px-[7px] py-[3px] font-mono text-[12px] font-medium";
  if (props.contact === "not_contacted") {
    const secs = Math.max(0, Math.floor((now - new Date(props.createdAt).getTime()) / 1000));
    const left = props.slaMinutes * 60 - secs;
    if (left <= 0) return <span className={`${base} bg-bad-bg text-bad`}>OVERDUE {fmt(-left)}</span>;
    if (left <= 300) return <span className={`${base} bg-wait-bg text-wait`}>{Math.ceil(left / 60)} MIN LEFT</span>;
    const m = Math.floor(secs / 60), s = secs % 60;
    return <span className={`${base} text-ink`}>{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}</span>;
  }
  if (props.nextFollowupAt && props.contact !== "closed") {
    const diff = Math.floor((now - new Date(props.nextFollowupAt).getTime()) / 1000);
    if (diff > 0) return <span className={`${base} bg-bad-bg text-bad`}>OVERDUE {fmt(diff)}</span>;
    return <span className={`${base} text-subtle`}>DUE IN {fmt(-diff)}</span>;
  }
  return null;
}

function fmt(secs: number) {
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m}M`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}H` : `${Math.floor(h / 24)}D`;
}
