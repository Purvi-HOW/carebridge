/**
 * Creates the demo staff logins in Firebase Authentication, their profiles in Firestore,
 * and the demo hospital with about 50 enquiries.
 *   npm run seed
 * Safe to run again: existing logins are kept, demo data is rebuilt.
 */
import { adminAuth } from "../src/lib/db/firestore";
import { firestoreStore } from "../src/lib/db/firestore";
import { seedDemo, seedProfiles, STAFF } from "../src/lib/db/seed";

const password = process.env.DEMO_PASSWORD || "CareBridge@2026";

async function main() {
  const auth = adminAuth();
  const ids: Record<string, string> = {};
  for (const [email, name] of STAFF) {
    const user = await auth.getUserByEmail(email).catch(() => auth.createUser({ email, password, displayName: name, emailVerified: true }));
    ids[email] = user.uid;
    console.log(`✓ login ${email}`);
  }
  const s = firestoreStore();
  await seedProfiles(s, ids);
  const out = await seedDemo(s);
  console.log(`✓ demo hospital: ${out.enquiries} enquiries, ${out.appointments} appointments, ${out.conversations} WhatsApp chats`);
  console.log(`\nSign in with any of the emails above and the password ${process.env.DEMO_PASSWORD ? "from DEMO_PASSWORD" : password}.`);
}
main().then(() => process.exit(0), (e) => { console.error("✗", e.message ?? e); process.exit(1); });
