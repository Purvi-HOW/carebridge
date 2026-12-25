/* ───────────────────────── Collections ─────────────────────────
 * One Firebase project = one hospital. Keeping each hospital's patient data in its
 * own project is the simplest strong isolation, and the free plan is per project.
 */
export const C = {
  hospital: "hospital", // single doc "main"
  branches: "branches",
  departments: "departments",
  doctors: "doctors",
  profiles: "profiles",
  campaigns: "campaigns",
  reasons: "reason_codes",
  rules: "routing_rules",
  templates: "message_templates",
  enquiries: "enquiries",
  activities: "activities",
  conversations: "conversations",
  messages: "messages",
  appointments: "appointments",
  slotLocks: "slot_locks",
  events: "integration_events",
  live: "live",
} as const;

export const BUSINESS = [C.enquiries, C.activities, C.conversations, C.messages, C.appointments, C.slotLocks, C.events];
export const REFERENCE = [C.branches, C.departments, C.doctors, C.campaigns, C.reasons, C.rules, C.templates];
