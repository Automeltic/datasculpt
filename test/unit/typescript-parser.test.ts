import { describe, it, expect } from 'vitest';
import { parseTypescriptFile } from '../../src/core/typescript-parser.js';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

describe('typescript parser', () => {
  const dir = './test-output-ts';
  const file = `${dir}/user.ts`;

  it('parses interface with faker tags', async () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      file,
      `export interface User {
  /** faker:uuid */
  id: string;
  /** faker:fullName */
  name: string;
  email: string;
  age: number;
  isActive: boolean;
  createdAt: Date;
  profile: { bio: string; score: number };
  tags: string[];
}
`
    );
    const parsed = await parseTypescriptFile(file, 'User');
    expect(parsed.name).toBe('User');
    expect(parsed.fields.id.faker).toBe('uuid');
    expect(parsed.fields.name.faker).toBe('fullName');
    expect(parsed.fields.age.type).toBe('number');
    expect(parsed.fields.isActive.type).toBe('boolean');
    expect(parsed.fields.createdAt.format).toBe('date-time');
    expect(parsed.fields.profile.type).toBe('object');
    expect(parsed.fields.profile.properties?.bio.type).toBe('string');
    expect(parsed.fields.tags.type).toBe('array');
    rmSync(dir, { recursive: true, force: true });
  });

  it('errors on missing interface', async () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, 'const x = 1;\n');
    await expect(parseTypescriptFile(file)).rejects.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });
});