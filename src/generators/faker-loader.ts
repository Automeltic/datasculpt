import { faker, type Faker } from '@faker-js/faker';
import type { GeneratorFunction } from '../types.js';

const cache = new Map<string, Faker>();

export function fakerFor(locale: string = 'en'): Faker {
  const key = (locale || 'en').replace('-', '_');
  if (cache.has(key)) return cache.get(key)!;

  let f: Faker;
  switch (key) {
    case 'en':
    case 'en_US':
    case 'en_GB':
    default:
      f = faker;
      break;
  }
  cache.set(key, f);
  return f;
}

export function lookupFakerPath(path: string, f: Faker): (() => unknown) | undefined {
  const parts = path.split('.');
  let cur: unknown = f;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return typeof cur === 'function' ? (cur as () => unknown) : undefined;
}

export function randomString(
  rng: () => number,
  min: number,
  max: number
): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const len = Math.floor(rng() * (max - min + 1)) + min;
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(rng() * chars.length)];
  }
  return out;
}

export type { GeneratorFunction };