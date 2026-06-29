import seedrandom from 'seedrandom';

export interface RNG {
  next(): number;
  intBetween(min: number, max: number): number;
  pick<T>(arr: readonly T[]): T;
  bool(): boolean;
  weighted<T>(items: readonly T[], weights: readonly number[]): T;
  shuffle<T>(arr: T[]): T[];
}

export function createRng(seed?: number): RNG {
  const prng = seedrandom(
    seed !== undefined ? String(seed) : String(Math.random())
  );

  return {
    next(): number {
      return prng();
    },
    intBetween(min: number, max: number): number {
      if (min > max) [min, max] = [max, min];
      return Math.floor(prng() * (max - min + 1)) + min;
    },
    pick<T>(arr: readonly T[]): T {
      if (arr.length === 0) throw new Error('Cannot pick from empty array');
      return arr[Math.floor(prng() * arr.length)];
    },
    bool(): boolean {
      return prng() < 0.5;
    },
    weighted<T>(items: readonly T[], weights: readonly number[]): T {
      if (items.length === 0) throw new Error('Cannot pick from empty array');
      if (items.length !== weights.length) {
        throw new Error('Items and weights must have the same length');
      }
      const total = weights.reduce((s, w) => s + w, 0);
      let r = prng() * total;
      for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    shuffle<T>(arr: T[]): T[] {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(prng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}