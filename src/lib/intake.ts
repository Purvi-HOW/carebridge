import "server-only";
import { insertEnquiry, logEvent, type IntakeInput } from "./db/repo";
import { sendOnEnquiry } from "./messaging";

export { logEvent };
export type { IntakeInput };

/** Creates an enquiry from any channel. Routing, duplicate checks and the audit trail run in the data layer. */
export async function createEnquiry(input: IntakeInput & { autoAck?: boolean }) {
  const r = await insertEnquiry(input);
  if (!r.duplicateDelivery && input.autoAck && input.whatsappOptIn) {
    try {
      await sendOnEnquiry(r.id, { templateKey: "ack" });
    } catch (e) {
      await logEvent("whatsapp", "ack.send", "failed", { enquiry: r.id }, String(e));
    }
  }
  return r;
}
