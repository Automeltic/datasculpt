import { describe, it, expect } from 'vitest';
import { generateRecords } from '../../src/core/data-pipeline.js';
import { GeneratorRegistry } from '../../src/core/generator-registry.js';
import { jsonSchemaToFieldDefinitions } from '../../src/core/schema-validator.js';
import { validateJsonSchema } from '../../src/core/schema-validator.js';

const schema = {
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

describe('data pipeline', () => {
  const reg = new GeneratorRegistry();
  const fields = jsonSchemaToFieldDefinitions(schema);

  it('generates correct count', () => {
    const out = [...generateRecords({ fields, count: 5, seed: 42, registry: reg })];
    expect(out.length).toBe(5);
  });

  it('is deterministic with same seed', () => {
    const a = JSON.stringify([...generateRecords({ fields, count: 5, seed: 42, registry: reg })]);
    const b = JSON.stringify([...generateRecords({ fields, count: 5, seed: 42, registry: reg })]);
    expect(a).toBe(b);
  });

  it('differs with different seed', () => {
    const a = JSON.stringify([...generateRecords({ fields, count: 5, seed: 42, registry: reg })]);
    const b = JSON.stringify([...generateRecords({ fields, count: 5, seed: 99, registry: reg })]);
    expect(a).not.toBe(b);
  });

  it('respects constraints', () => {
    const out = [...generateRecords({ fields, count: 30, seed: 1, registry: reg })];
    for (const r of out) {
      expect((r.age as number) >= 18 && (r.age as number) <= 99).toBe(true);
      expect(['admin', 'user']).toContain(r.role);
    }
  });
});

describe('schema validation', () => {
  it('accepts valid schema', () => {
    const r = validateJsonSchema(schema);
    expect(r.valid).toBe(true);
  });

  it('rejects invalid schema', () => {
    const r = validateJsonSchema({ type: 'invalidType' });
    expect(r.valid).toBe(false);
  });
});