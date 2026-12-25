import "server-only";
import { matches, sortBy, type Row, type Store } from "./store";

/** In-memory store for preview mode. Data lives until the dev server restarts. */
export function memoryStore(): Store {
  const g = globalThis as any;
  const db: Record<string, Map<string, Row>> = (g.__cbMem ??= {});
  const col = (c: string) => (db[c] ??= new Map());
  const clone = <T,>(x: T): T => (x == null ? x : JSON.parse(JSON.stringify(x)));

  return {
    async get(c, id) { return clone(col(c).get(id) ?? null); },
    async query(c, o = {}) {
      let rows = Array.from(col(c).values()).filter((r) => matches(r, o.where));
      if (o.orderBy) rows = sortBy(rows, o.orderBy[0], o.orderBy[1]);
      if (o.limit != null) rows = rows.slice(0, o.limit);
      return clone(rows);
    },
    async count(c, where) { return Array.from(col(c).values()).filter((r) => matches(r, where)).length; },
    async set(c, id, row) { col(c).set(id, clone({ ...row, id })); },
    async update(c, id, patch) {
      const cur = col(c).get(id);
      if (!cur) throw new Error(`NOT_FOUND: ${c}/${id}`);
      col(c).set(id, clone({ ...cur, ...patch }));
    },
    async create(c, id, row) {
      if (col(c).has(id)) throw new Error("ALREADY_EXISTS");
      col(c).set(id, clone({ ...row, id }));
    },
    async delete(c, id) { col(c).delete(id); },
    async setMany(c, rows) { for (const r of rows) col(c).set(r.id, clone(r)); },
    async clear(c) { col(c).clear(); },
    async nextSeq(name, start) {
      const cur = col("counters").get(name)?.value as number | undefined;
      const next = Math.max(cur ?? start - 1, start - 1) + 1;
      col("counters").set(name, { id: name, value: next });
      return next;
    },
  };
}
