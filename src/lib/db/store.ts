import "server-only";
import { isPreview } from "../preview/flag";
import { memoryStore } from "./memory";

export type Row = Record<string, any>;
export type Op = "==" | "!=" | "<" | "<=" | ">" | ">=" | "in";
export type Where = [field: string, op: Op, value: any];
export type QueryOpts = { where?: Where[]; orderBy?: [string, "asc" | "desc"]; limit?: number };

/**
 * The only way the app touches data. Two implementations:
 *  - Firestore (firebase-admin), used for real.
 *  - In memory, used by `npm run preview` (no Firebase project needed).
 *
 * Query rule, so no composite indexes are ever needed in Firestore:
 * use either equality filters only (sort in code), or one range/inequality field
 * that is also the orderBy field.
 */
export interface Store {
  get(col: string, id: string): Promise<Row | null>;
  query(col: string, opts?: QueryOpts): Promise<Row[]>;
  count(col: string, where?: Where[]): Promise<number>;
  set(col: string, id: string, row: Row): Promise<void>;
  update(col: string, id: string, patch: Row): Promise<void>;
  /** Creates a document; throws Error("ALREADY_EXISTS") if the id is taken. Used for slot locks. */
  create(col: string, id: string, row: Row): Promise<void>;
  delete(col: string, id: string): Promise<void>;
  /** Writes many documents (in chunks). */
  setMany(col: string, rows: Row[]): Promise<void>;
  /** Deletes every document in a collection. Demo reset only. */
  clear(col: string): Promise<void>;
  /** Atomic counter, e.g. for CB- reference numbers. */
  nextSeq(name: string, start: number): Promise<number>;
}

let cached: Store | null = null;

export function store(): Store {
  if (cached) return cached;
  if (isPreview()) cached = memoryStore();
  else {
    // Loaded lazily so preview mode never needs firebase-admin credentials.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { firestoreStore } = require("./firestore") as typeof import("./firestore");
    cached = firestoreStore();
  }
  return cached;
}

/* Helpers shared by both implementations */
export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

export function matches(row: Row, where: Where[] = []) {
  return where.every(([f, op, v]) => {
    const x = row[f];
    switch (op) {
      case "==": return (x ?? null) === v;
      case "!=": return x !== undefined && x !== v;
      case "<": return x != null && x < v;
      case "<=": return x != null && x <= v;
      case ">": return x != null && x > v;
      case ">=": return x != null && x >= v;
      case "in": return (v as any[]).includes(x ?? null);
    }
  });
}

export function sortBy<T extends Row>(rows: T[], field: string, dir: "asc" | "desc" = "asc") {
  const s = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a[field], y = b[field];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return x < y ? -s : x > y ? s : 0;
  });
}
