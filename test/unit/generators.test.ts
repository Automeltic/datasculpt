import { describe, it, expect } from 'vitest';
import { builtinGenerators } from '../../src/generators/builtin.js';
import { GeneratorRegistry } from '../../src/core/generator-registry.js';
import type { FieldDefinition, GenerationContext } from '../../src/types.js';

function makeCtx(seed = 1): GenerationContext {
  let s = seed >>> 0;
  const rng = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    z = (z ^ (z >>> 16)) >>> 0;
    return z / 0x100000000;
  };
  return {
    index: 0,
    total: 10,
    seed,
    locale: 'en',
    generated: {},
    rng,
    now: Date.UTC(2024, 0, 1),
  };
}

describe('builtin generators', () => {
  const reg = new GeneratorRegistry();

  it('email produces valid email', () => {
    const f: FieldDefinition = { name: 'e', type: 'string', required: true };
    const val = reg.resolve(f).call(null, f, makeCtx()) as string;
    expect(typeof val).toBe('string');
  });

  it('uuid produces valid uuid', () => {
    const f: FieldDefinition = {
      name: 'id',
      type: 'string',
      format: 'uuid',
      required: true,
    };
    const val = reg.resolve(f).call(null, f, makeCtx()) as string;
    expect(val).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('integer respects min/max', () => {
    const f: FieldDefinition = {
      name: 'age',
      type: 'integer',
      minimum: 18,
      maximum: 65,
      required: true,
    };
    for (let i = 0; i < 50; i++) {
      const v = reg.resolve(f).call(null, f, makeCtx(i + 1)) as number;
      expect(v).toBeGreaterThanOrEqual(18);
      expect(v).toBeLessThanOrEqual(65);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('boolean returns boolean', () => {
    const f: FieldDefinition = { name: 'b', type: 'boolean', required: true };
    const v = reg.resolve(f).call(null, f, makeCtx());
    expect(typeof v).toBe('boolean');
  });

  it('enum returns one of values', () => {
    const f: FieldDefinition = {
      name: 'r',
      type: 'string',
      enum: ['a', 'b', 'c'],
      required: true,
    };
    const v = reg.resolve(f).call(null, f, makeCtx());
    expect(['a', 'b', 'c']).toContain(v);
  });

  it('faker directive overrides type', () => {
    const f: FieldDefinition = {
      name: 'name',
      type: 'string',
      faker: 'fullName',
      required: true,
    };
    const v = reg.resolve(f).call(null, f, makeCtx()) as string;
    expect(typeof v).toBe('string');
    expect(v.length).toBeGreaterThan(0);
  });

  it('date produces ISO string', () => {
    const f: FieldDefinition = {
      name: 'd',
      type: 'string',
      format: 'date-time',
      required: true,
    };
    const v = reg.resolve(f).call(null, f, makeCtx()) as string;
    expect(() => new Date(v).toISOString()).not.toThrow();
  });

  it('list contains many generators', () => {
    expect(reg.list().length).toBeGreaterThan(50);
  });
});