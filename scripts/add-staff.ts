/**
 * Adds a real staff member (or changes their role).
 *   npm run add-staff -- --email nurse@hospital.in --name "Asha R." --role agent [--team "Team A"] [--password "…"]
 * Roles: admin, supervisor, agent, front_desk, marketing. Without --password a reset link is printed instead.
 */
import { adminAuth, firestoreStore } from "../src/lib/db/firestore";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ROLES = ["admin", "supervisor", "agent", "front_desk", "marketing"];

async function main() {
  const email = arg("email"), name = arg("name"), role = arg("role") ?? "agent", team = arg("team") ?? null, password = arg("password");
  if (!email || !name || !ROLES.includes(role)) throw new Error('Usage: npm run add-staff -- --email a@b.in --name "Full Name" --role agent');
  const auth = adminAuth();
  const user = await auth.getUserByEmail(email).catch(() => auth.createUser({ email, displayName: name, ...(password ? { password } : {}) }));
  if (password) await auth.updateUser(user.uid, { password });
  const s = firestoreStore();
  const existing = await s.get("profiles", user.uid);
  await s.set("profiles", user.uid, { ...(existing ?? { department_ids: [], last_assigned_at: null }), email, full_name: name, role, team, active: true });
  console.log(`✓ ${email} is now ${role}${team ? ` on ${team}` : ""}`);
  if (!password) console.log(`  Password set-up link: ${await auth.generatePasswordResetLink(email)}`);
}
main().then(() => process.exit(0), (e) => { console.error("✗", e.message ?? e); process.exit(1); });
