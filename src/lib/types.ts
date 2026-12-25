export type Role = "admin" | "supervisor" | "agent" | "front_desk" | "marketing";
export type Source = "meta" | "whatsapp" | "qr" | "phone" | "walk_in";
export type Qual = "new" | "valid" | "junk" | "not_qualified";
export type Contact = "not_contacted" | "attempted" | "reached" | "follow_up" | "closed";
export type Appt = "requested" | "pending" | "booked" | "attended" | "no_show" | "rescheduled" | "cancelled";
export type Conv = "not_set" | "converted" | "not_converted";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  team: string | null;
};

export type Hospital = { id: string; name: string; logo_url: string | null; timezone: string; sla_minutes: number; conversion_rule: string; ai_enabled?: boolean; phone?: string | null; opd_hours?: string | null };

export type Enquiry = {
  id: string;
  ref: string;
  name: string;
  phone: string;
  source: Source;
  campaign_id: string | null;
  branch_id: string | null;
  department_id: string | null;
  owner_id: string | null;
  need: string | null;
  preferred_time: string | null;
  qualification: Qual;
  contact: Contact;
  appointment: Appt | null;
  conversion: Conv;
  reason_code: string | null;
  next_followup_at: string | null;
  first_contacted_at: string | null;
  is_duplicate: boolean;
  created_at: string;
};
