import "server-only";

export const metaMode = () => (process.env.META_MODE === "live" ? "live" : "simulate");

export type MetaLead = { leadgenId: string; formId?: string; adId?: string; name: string; phone: string; fields: Record<string, string> };

/** Fetches a lead's answers from the Graph API after a leadgen webhook. */
export async function fetchLead(leadgenId: string): Promise<MetaLead> {
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!token) throw new Error("META_PAGE_ACCESS_TOKEN is not set");
  const v = process.env.META_GRAPH_VERSION || "v26.0";
  const res = await fetch(`https://graph.facebook.com/${v}/${leadgenId}?fields=field_data,form_id,ad_id,created_time&access_token=${encodeURIComponent(token)}`);
  const json: any = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || `Graph API ${res.status}`);
  const fields: Record<string, string> = {};
  for (const f of json.field_data ?? []) fields[f.name] = (f.values ?? []).join(", ");
  const name = fields.full_name || [fields.first_name, fields.last_name].filter(Boolean).join(" ") || "Meta lead";
  const phone = fields.phone_number || fields.phone || "";
  return { leadgenId, formId: json.form_id, adId: json.ad_id, name, phone, fields };
}
