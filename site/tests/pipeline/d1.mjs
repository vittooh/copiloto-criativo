// Shim minimo da API do D1 sobre node:sqlite, para testar as Functions sem wrangler.
// criarD1() abre um banco em memoria e aplica site/migrations/pipeline/*.sql em ordem.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const DIR = fileURLToPath(new URL("../../migrations/pipeline/", import.meta.url));

class Stmt {
  constructor(raw, sql, args = []) { this.raw = raw; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.raw, this.sql, args); }
  _p() { return this.raw.prepare(this.sql); }
  async first(col) { const r = this._p().get(...this.args); if (!r) return null; return col ? r[col] : { ...r }; }
  async all() { return { results: this._p().all(...this.args).map((r) => ({ ...r })), success: true }; }
  async run() { const r = this._p().run(...this.args); return { success: true, meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; }
  _sync() {
    const p = this._p();
    if (/^\s*select/i.test(this.sql)) return { results: p.all(...this.args).map((r) => ({ ...r })) };
    const r = p.run(...this.args);
    return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } };
  }
}

export function criarD1() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");
  for (const f of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) raw.exec(readFileSync(join(DIR, f), "utf8"));
  return {
    raw,
    prepare: (sql) => new Stmt(raw, sql),
    async batch(stmts) {
      raw.exec("BEGIN");
      try { const out = stmts.map((s) => s._sync()); raw.exec("COMMIT"); return out; }
      catch (e) { raw.exec("ROLLBACK"); throw e; }
    },
  };
}
