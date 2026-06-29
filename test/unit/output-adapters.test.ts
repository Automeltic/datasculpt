import { describe, it, expect } from 'vitest';
import { JsonOutputAdapter, NdjsonOutputAdapter, CsvOutputAdapter } from '../../src/output/file-adapters.js';
import { SqliteOutputAdapter } from '../../src/output/db-adapters.js';
import { readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import Database from 'better-sqlite3';

describe('JSON output adapter', () => {
  it('writes JSON array file', async () => {
    const path = './test-output/out.json';
    const adapter = new JsonOutputAdapter(path);
    await adapter.write([{ a: 1 }, { a: 2 }]);
    await adapter.close();
    const content = JSON.parse(await readFile(path, 'utf-8'));
    expect(content).toEqual([{ a: 1 }, { a: 2 }]);
    await rm('./test-output', { recursive: true, force: true });
  });
});

describe('NDJSON output adapter', () => {
  it('writes one JSON per line', async () => {
    const path = './test-output/out.ndjson';
    const adapter = new NdjsonOutputAdapter(path);
    await adapter.write([{ a: 1 }, { a: 2 }]);
    await adapter.close();
    const content = (await readFile(path, 'utf-8')).trim().split('\n');
    expect(content.length).toBe(2);
    expect(JSON.parse(content[0])).toEqual({ a: 1 });
    await rm('./test-output', { recursive: true, force: true });
  });
});

describe('CSV output adapter', () => {
  it('writes CSV with header', async () => {
    const path = './test-output/out.csv';
    const adapter = new CsvOutputAdapter(path);
    await adapter.write([{ name: 'Alice', age: 30 }, { name: 'Bob', age: 25 }]);
    await adapter.close();
    const content = await readFile(path, 'utf-8');
    const lines = content.trim().split('\n');
    expect(lines[0]).toBe('name,age');
    expect(lines.length).toBe(3);
    await rm('./test-output', { recursive: true, force: true });
  });

  it('escapes commas and quotes', async () => {
    const path = './test-output/out.csv';
    const adapter = new CsvOutputAdapter(path);
    await adapter.write([{ text: 'hello, "world"' }]);
    await adapter.close();
    const content = await readFile(path, 'utf-8');
    expect(content).toContain('"hello, ""world"""');
    await rm('./test-output', { recursive: true, force: true });
  });
});

describe('SQLite output adapter', () => {
  it('inserts rows into a table', async () => {
    const path = './test-output/test.db';
    const adapter = new SqliteOutputAdapter(path, 'users', 'create');
    await adapter.init();
    await adapter.write([
      { id: '1', name: 'Alice', isActive: true },
      { id: '2', name: 'Bob', isActive: false },
    ]);
    await adapter.close();

    const db = new Database(path);
    const rows = db.prepare('SELECT * FROM users ORDER BY id').all();
    expect(rows.length).toBe(2);
    expect(rows[0].name).toBe('Alice');
    db.close();
    await rm('./test-output', { recursive: true, force: true });
  });
});