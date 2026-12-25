"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types";

const ITEMS: { href: string; label: string; roles: Role[] }[] = [
  { href: "/queue", label: "Work queue", roles: ["admin", "supervisor", "agent", "front_desk"] },
  { href: "/inbox", label: "WhatsApp inbox", roles: ["admin", "supervisor", "agent"] },
  { href: "/appointments", label: "Appointments", roles: ["admin", "supervisor", "agent", "front_desk"] },
  { href: "/qr", label: "QR codes", roles: ["admin", "marketing", "supervisor"] },
  { href: "/insights", label: "Insights", roles: ["admin", "supervisor", "marketing"] },
  { href: "/admin", label: "Admin", roles: ["admin"] },
];

export function Nav({ role, unread }: { role: Role; unread: number }) {
  const path = usePathname();
  const items = ITEMS.filter((i) => i.roles.includes(role));
  return (
    <nav className="flex shrink-0 overflow-x-auto border-b border-line md:w-[220px] md:flex-col md:border-b-0 md:border-r md:py-6" aria-label="Main">
      {items.map((it, i) => {
        const active = path.startsWith(it.href) || (it.href === "/queue" && path.startsWith("/enquiries"));
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-baseline gap-3 whitespace-nowrap border-soft px-4 py-3 text-sm font-medium md:border-b ${
              active ? "bg-ink text-paper" : "text-muted hover:bg-raised hover:text-ink"
            }`}
          >
            <span className={`font-mono text-[10px] ${active ? "text-lime" : "text-subtle"}`}>{String(i + 1).padStart(2, "0")}</span>
            {it.label}
            {it.href === "/inbox" && unread > 0 && <span className="ml-auto font-mono text-xs">{unread}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
