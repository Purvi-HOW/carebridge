import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * WhatsApp Cloud API adapter. In "simulate" mode nothing leaves the server and
 * messages are marked delivered; in "live" mode it calls graph.facebook.com.
 */
export const whatsappMode = () => (process.env.WHATSAPP_MODE === "live" ? "live" : "simulate");

type SendResult = { ok: true; id: string; state: "sent" | "delivered" } | { ok: false; error: string };

const graph = (path: string) =>
  `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v26.0"}/${path}`;

export function toWaNumber(phone: string) {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? "91" + d : d;
}

export async function sendWhatsApp(opts: {
  to: string;
  text: string;
  template?: { name: string; language: string; params: string[] } | null;
  withinWindow: boolean; // true if the patient wrote to us in the last 24h
}): Promise<SendResult> {
  if (whatsappMode() === "simulate") {
    // Numbers ending in 0000 fail, so the demo can show a failed send.
    if (opts.to.replace(/\D/g, "").endsWith("0000")) return { ok: false, error: "131026: Message undeliverable (simulated)" };
    return { ok: true, id: "sim-" + crypto.randomUUID(), state: "delivered" };
  }
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return { ok: false, error: "WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)" };

  // Outside the 24-hour window WhatsApp only allows approved templates.
  const body =
    opts.withinWindow || !opts.template
      ? { messaging_product: "whatsapp", to: toWaNumber(opts.to), type: "text", text: { body: opts.text } }
      : {
          messaging_product: "whatsapp",
          to: toWaNumber(opts.to),
          type: "template",
          template: {
            name: opts.template.name,
            language: { code: opts.template.language },
            components: opts.template.params.length
              ? [{ type: "body", parameters: opts.template.params.map((t) => ({ type: "text", text: t })) }]
              : [],
          },
        };

  const res = await fetch(graph(`${phoneId}/messages`), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: json?.error?.message || `HTTP ${res.status}` };
  return { ok: true, id: json.messages?.[0]?.id, state: "sent" };
}

/** Meta signs webhook bodies with the app secret. */
export function verifySignature(raw: string, header: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // allow unsigned only in local dev
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(header.slice(7));
  return a.length === b.length && timingSafeEqual(a, b);
}
