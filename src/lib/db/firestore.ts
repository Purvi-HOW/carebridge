import "server-only";
import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getFirestore, type Firestore, type Query } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Row, Store } from "./store";

/**
 * firebase-admin setup. On Vercel set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and
 * FIREBASE_PRIVATE_KEY (from a service-account JSON). With the Firebase emulators,
 * FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST are picked up automatically.
 */
function normalizeKey(raw?: string) {
  if (!raw) return undefined;
  let k = raw.trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) k = k.slice(1, -1);
  k = k.replace(/\\r/g, "").replace(/\r/g, "").replace(/\\n/g, "\n").trim();
  const m = k.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/);
  if (!m) return k;
  const body = m[1].replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PRIVATE KEY-----\n${lines.join("\n")}\n-----END PRIVATE KEY-----\n`;
}

export function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = normalizeKey(process.env.FIREBASE_PRIVATE_KEY);
  if (clientEmail && privateKey) return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) return initializeApp({ projectId: projectId || "demo-carebridge" });
  throw new Error("Firebase is not configured: set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.");
}

let fs: Firestore | null = null;
function db() {
  if (fs) return fs;
  fs = getFirestore(adminApp());
  try { fs.settings({ ignoreUndefinedProperties: true }); } catch { /* already set (dev hot reload) */ }
  return fs;
}

export const adminAuth = () => getAuth(adminApp());

export function firestoreStore(): Store {
  const build = (col: string, o: { where?: any[]; orderBy?: [string, "asc" | "desc"]; limit?: number } = {}) => {
    let q: Query = db().collection(col);
    for (const [f, op, v] of o.where ?? []) q = q.where(f, op, v);
    if (o.orderBy) q = q.orderBy(o.orderBy[0], o.orderBy[1]);
    if (o.limit != null) q = q.limit(o.limit);
    return q;
  };
  return {
    async get(col, id) {
      const s = await db().collection(col).doc(id).get();
      return s.exists ? ({ ...s.data(), id: s.id } as Row) : null;
    },
    async query(col, o) {
      const s = await build(col, o).get();
      return s.docs.map((d) => ({ ...d.data(), id: d.id }));
    },
    async count(col, where) {
      const s = await build(col, { where }).count().get();
      return s.data().count;
    },
    async set(col, id, row) { await db().collection(col).doc(id).set({ ...row, id }); },
    async update(col, id, patch) { await db().collection(col).doc(id).update(patch); },
    async create(col, id, row) {
      try {
        await db().collection(col).doc(id).create({ ...row, id });
      } catch (e: any) {
        if (e?.code === 6 || /already exists/i.test(String(e?.message))) throw new Error("ALREADY_EXISTS");
        throw e;
      }
    },
    async delete(col, id) { await db().collection(col).doc(id).delete(); },
    async setMany(col, rows) {
      for (let i = 0; i < rows.length; i += 400) {
        const b = db().batch();
        for (const r of rows.slice(i, i + 400)) b.set(db().collection(col).doc(r.id), r);
        await b.commit();
      }
    },
    async clear(col) {
      for (;;) {
        const s = await db().collection(col).limit(400).get();
        if (s.empty) return;
        const b = db().batch();
        s.docs.forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    },
    async nextSeq(name, start) {
      const ref = db().collection("counters").doc(name);
      return db().runTransaction(async (t) => {
        const cur = (await t.get(ref)).data()?.value as number | undefined;
        const next = Math.max(cur ?? start - 1, start - 1) + 1;
        t.set(ref, { value: next });
        return next;
      });
    },
  };
}
