import type { Appt, Contact, Conv, Qual, Source } from "./types";

export type Tone = "ok" | "wait" | "bad" | "move" | "none" | "solid";

export const QUAL: Record<Qual, [string, Tone]> = {
  new: ["New", "move"],
  valid: ["Valid", "ok"],
  junk: ["Junk", "bad"],
  not_qualified: ["Not qualified", "none"],
};
export const CONTACT: Record<Contact, [string, Tone]> = {
  not_contacted: ["Not contacted", "none"],
  attempted: ["Attempted", "move"],
  reached: ["Reached", "ok"],
  follow_up: ["Follow-up", "wait"],
  closed: ["Closed", "none"],
};
export const APPT: Record<Appt, [string, Tone]> = {
  requested: ["Requested", "move"],
  pending: ["Pending", "wait"],
  booked: ["Booked", "ok"],
  attended: ["Attended", "solid"],
  no_show: ["No-show", "bad"],
  rescheduled: ["Rescheduled", "wait"],
  cancelled: ["Cancelled", "none"],
};
export const CONV: Record<Conv, [string, Tone]> = {
  not_set: ["Not set", "none"],
  converted: ["Converted", "solid"],
  not_converted: ["Not converted", "none"],
};
export const SOURCE: Record<Source, [string, string]> = {
  meta: ["MT", "Meta"],
  whatsapp: ["WA", "WhatsApp"],
  qr: ["QR", "QR code"],
  phone: ["PH", "Phone"],
  walk_in: ["WI", "Walk-in"],
};
