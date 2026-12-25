import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type ParamValue = string | number | bigint | Uint8Array | null;

class MockD1PreparedStatement {
  private db: DatabaseSync;
  private sql: string;
  private params: ParamValue[] = [];
  constructor(db: DatabaseSync, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...values: ParamValue[]): MockD1PreparedStatement {
    const next = new MockD1PreparedStatement(this.db, this.sql);
    next.params = values.map((v) => (v === undefined ? null : v));
    return next;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ success: true; results: T[]; meta: { changes: number } }> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as T[];
    return { success: true, results: rows, meta: { changes: 0 } };
  }

  async run(): Promise<{ success: true; results: unknown[]; meta: { changes: number; last_row_id: number } }> {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return {
      success: true,
      results: [],
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }
}

export class MockD1Database {
  public readonly sqlite: DatabaseSync;

  constructor(migrationSqlPath?: string) {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    const sqlPath =
      migrationSqlPath ?? path.resolve(process.cwd(), 'migrations/0001_initial.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    this.sqlite.exec(sql);
  }

  prepare(sql: string): D1PreparedStatement {
    return new MockD1PreparedStatement(this.sqlite, sql) as unknown as D1PreparedStatement;
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    this.sqlite.exec('BEGIN IMMEDIATE;');
    try {
      const results: D1Result<T>[] = [];
      for (const s of statements) {
        const res = await (s as unknown as MockD1PreparedStatement).run();
        results.push(res as unknown as D1Result<T>);
      }
      this.sqlite.exec('COMMIT;');
      return results;
    } catch (err) {
      this.sqlite.exec('ROLLBACK;');
      throw err;
    }
  }

  async exec(sql: string) {
    this.sqlite.exec(sql);
    return { count: 1, duration: 0 };
  }

  close() {
    this.sqlite.close();
  }
}
