export function fillTemplate(body: string, vars: Record<string, string | undefined>) {
  return body.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
}
/** Ordered placeholder names, used as WhatsApp template body parameters. */
export function templateParams(body: string, vars: Record<string, string | undefined>) {
  return Array.from(body.matchAll(/\{\{(\w+)\}\}/g)).map((m) => vars[m[1]] ?? "");
}
