import { describe, it, expect, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const exec = promisify(execFile);
const CLI = resolve(__dirname, '../../dist/main.js');

const SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string', faker: 'fullName' },
    email: { type: 'string', format: 'email' },
    age: { type: 'integer', minimum: 18, maximum: 99 },
    role: { type: 'string', enum: ['admin', 'user'] },
  },
  required: ['id', 'name', 'email'],
};

describe('CLI e2e', () => {
  afterAll(async () => {
    await rm('./test-e2e', { recursive: true, force: true });
  });

  it('prints version', async () => {
    const { stdout } = await exec('node', [CLI, '--version']);
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('generates JSON output', async () => {
    await mkdir('./test-e2e', { recursive: true });
    await writeFile('./test-e2e/schema.json', JSON.stringify(SCHEMA));
    await exec('node', [CLI, 'generate', './test-e2e/schema.json', '--count', '10', '--seed', '42', '-o', './test-e2e/out.json', '-q']);
    const out = JSON.parse(await readFile('./test-e2e/out.json', 'utf-8'));
    expect(out.length).toBe(10);
    expect(out[0].id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('generates CSV output', async () => {
    await exec('node', [CLI, 'generate', './test-e2e/schema.json', '--count', '5', '--seed', '7', '-o', './test-e2e/out.csv', '-f', 'csv', '-q']);
    const content = await readFile('./test-e2e/out.csv', 'utf-8');
    const lines = content.trim().split('\n');
    expect(lines.length).toBe(6);
    expect(lines[0]).toBe('id,name,email,age,role');
  });

  it('is deterministic across runs', async () => {
    await exec('node', [CLI, 'generate', './test-e2e/schema.json', '--count', '5', '--seed', '42', '-o', './test-e2e/a.json', '-q']);
    await exec('node', [CLI, 'generate', './test-e2e/schema.json', '--count', '5', '--seed', '42', '-o', './test-e2e/b.json', '-q']);
    const a = await readFile('./test-e2e/a.json', 'utf-8');
    const b = await readFile('./test-e2e/b.json', 'utf-8');
    expect(a).toBe(b);
  });

  it('validates a schema', async () => {
    const { stdout, stderr } = await exec('node', [CLI, 'validate', './test-e2e/schema.json']);
    const combined = stdout + stderr;
    expect(combined).toContain('valid');
  });

  it('lists generators', async () => {
    const { stdout } = await exec('node', [CLI, 'list-generators']);
    expect(stdout).toContain('email');
    expect(stdout).toContain('uuid');
  });

  it('init scaffolds config', async () => {
    await exec('node', [CLI, 'init', '-f', 'json'], { cwd: './test-e2e' });
    expect(existsSync('./test-e2e/.datasculptrc.json')).toBe(true);
  });
});