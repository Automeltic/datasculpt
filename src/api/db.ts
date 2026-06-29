import Database from 'better-sqlite3';
import type { Database as Db } from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

export interface SchemaRecord {
  id: string;
  name: string;
  definition: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobRecord {
  id: string;
  schemaId: string | null;
  config: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  outputPath: string | null;
  recordCount: number | null;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
}

export interface PluginRecord {
  id: string;
  name: string;
  packageName: string | null;
  version: string | null;
  enabled: boolean;
}

export class ApiDatabase {
  private db: Db;

  constructor(path: string = ':memory:') {
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schemas (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        definition TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS generation_jobs (
        id TEXT PRIMARY KEY,
        schema_id TEXT REFERENCES schemas(id),
        config TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','running','completed','failed')),
        output_path TEXT,
        record_count INTEGER,
        started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        error TEXT
      );
      CREATE TABLE IF NOT EXISTS plugins (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        package_name TEXT,
        version TEXT,
        enabled BOOLEAN DEFAULT 1
      );
    `);
  }

  // Schemas
  createSchema(name: string, definition: unknown): SchemaRecord {
    const id = randomUUID();
    const defStr = typeof definition === 'string' ? definition : JSON.stringify(definition);
    this.db
      .prepare('INSERT INTO schemas (id, name, definition) VALUES (?, ?, ?)')
      .run(id, name, defStr);
    return this.getSchema(id)!;
  }

  getSchema(id: string): SchemaRecord | undefined {
    const row = this.db
      .prepare('SELECT * FROM schemas WHERE id = ?')
      .get(id) as any;
    if (!row) return undefined;
    return {
      id: row.id,
      name: row.name,
      definition: row.definition,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  listSchemas(): SchemaRecord[] {
    const rows = this.db.prepare('SELECT * FROM schemas ORDER BY created_at DESC').all() as any[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      definition: row.definition,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  deleteSchema(id: string): boolean {
    const result = this.db.prepare('DELETE FROM schemas WHERE id = ?').run(id);
    return result.changes > 0;
  }

  // Jobs
  createJob(config: unknown, schemaId?: string): JobRecord {
    const id = randomUUID();
    this.db
      .prepare(
        'INSERT INTO generation_jobs (id, schema_id, config, status) VALUES (?, ?, ?, ?)'
      )
      .run(id, schemaId ?? null, JSON.stringify(config), 'running');
    return this.getJob(id)!;
  }

  getJob(id: string): JobRecord | undefined {
    const row = this.db
      .prepare('SELECT * FROM generation_jobs WHERE id = ?')
      .get(id) as any;
    if (!row) return undefined;
    return {
      id: row.id,
      schemaId: row.schema_id,
      config: row.config,
      status: row.status,
      outputPath: row.output_path,
      recordCount: row.record_count,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      error: row.error,
    };
  }

  listJobs(): JobRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM generation_jobs ORDER BY started_at DESC')
      .all() as any[];
    return rows.map((row) => ({
      id: row.id,
      schemaId: row.schema_id,
      config: row.config,
      status: row.status,
      outputPath: row.output_path,
      recordCount: row.record_count,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      error: row.error,
    }));
  }

  completeJob(
    id: string,
    result: { outputPath?: string; recordCount: number }
  ): void {
    this.db
      .prepare(
        'UPDATE generation_jobs SET status = ?, output_path = ?, record_count = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?'
      )
      .run('completed', result.outputPath ?? null, result.recordCount, id);
  }

  failJob(id: string, error: string): void {
    this.db
      .prepare(
        'UPDATE generation_jobs SET status = ?, error = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?'
      )
      .run('failed', error, id);
  }

  // Plugins
  listPlugins(): PluginRecord[] {
    const rows = this.db.prepare('SELECT * FROM plugins').all() as any[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      packageName: row.package_name,
      version: row.version,
      enabled: !!row.enabled,
    }));
  }

  close(): void {
    this.db.close();
  }
}