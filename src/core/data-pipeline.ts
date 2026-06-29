import type {
  FieldDefinition,
  GenerationContext,
} from '../types.js';
import type { GeneratorRegistry } from './generator-registry.js';
import { faker } from '@faker-js/faker';

function seedFaker(seed: number): void {
  faker.seed(seed);
}

function deriveNow(seed: number): number {
  // Stable reference time derived from seed (Jan 1 2024 + seed days)
  const base = Date.UTC(2024, 0, 1);
  const offset = (Math.imul(seed, 0x9e3779b9) >>> 0) % (365 * 24 * 60 * 60 * 1000);
  return base + offset;
}

export interface GenerateOptions {
  fields: Record<string, FieldDefinition>;
  count: number;
  seed?: number;
  locale?: string;
  nullProbability?: number;
  fieldOverrides?: Record<
    string,
    { generator?: string; options?: Record<string, unknown> }
  >;
  registry: GeneratorRegistry;
}

export function* generateRecords(
  opts: GenerateOptions
): Iterable<Record<string, unknown>> {
  const { fields, count, registry } = opts;
  const seed = opts.seed ?? Date.now();
  const locale = opts.locale ?? 'en';
  const nullProb = opts.nullProbability ?? 0;
  // Use a stable "now" derived from the seed for deterministic date output.
  // When no seed provided, use real current time.
  const now = opts.seed !== undefined ? deriveNow(opts.seed) : Date.now();

  const generated: Record<string, unknown[]> = {};

  for (let i = 0; i < count; i++) {
    // Seed faker deterministically per record so output is reproducible
    const recordSeed = (Math.imul(seed, 0x9e3779b9) ^ i) >>> 0;
    seedFaker(recordSeed);
    const ctx: GenerationContext = {
      index: i,
      total: count,
      seed,
      locale,
      generated,
      rng: makeRng(recordSeed),
      now,
    };
    const record: Record<string, unknown> = {};

    for (const [fieldName, field] of Object.entries(fields)) {
      // Foreign-key resolution
      if (field.xForeignKey || field.ref) {
        const refName = field.xForeignKey ?? field.ref!;
        const refRecords = generated[refName];
        if (refRecords && refRecords.length > 0) {
          const pick = refRecords[Math.floor(ctx.rng() * refRecords.length)];
          record[fieldName] =
            typeof pick === 'object' && pick && 'id' in pick
              ? (pick as Record<string, unknown>).id
              : pick;
          continue;
        }
      }

      // Null probability
      if (!field.required && nullProb > 0 && ctx.rng() < nullProb) {
        record[fieldName] = null;
        continue;
      }

      // Field overrides
      const override = opts.fieldOverrides?.[fieldName];
      if (override?.generator) {
        const gen = (registry as any).generators.get(override.generator);
        if (gen) {
          record[fieldName] = gen(field, ctx);
          continue;
        }
      }

      const value = generateField(field, ctx, registry);
      record[fieldName] = value;
      generated[fieldName] = generated[fieldName] ?? [];
      generated[fieldName].push(value);
    }
    yield record;
  }
}

function generateField(
  field: FieldDefinition,
  ctx: GenerationContext,
  registry: GeneratorRegistry
): unknown {
  // Nested object
  if (field.type === 'object' && field.properties) {
    const obj: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(field.properties)) {
      obj[k] = generateField(f, ctx, registry);
    }
    return obj;
  }
  // Array items
  if (field.type === 'array' && field.items) {
    const len = Math.floor(ctx.rng() * 5) + 1;
    const arr: unknown[] = [];
    for (let i = 0; i < len; i++) {
      arr.push(generateField(field.items, ctx, registry));
    }
    return arr;
  }
  const fn = registry.resolve(field);
  return fn(field, ctx);
}

function makeRng(seed: number): () => number {
  // SplitMix32 - good dispersion from sequential seeds
  let s = seed >>> 0;
  if (s === 0) s = 0x9e3779b9;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    z = (z ^ (z >>> 16)) >>> 0;
    return z / 0x100000000;
  };
}