import { cosmiconfig } from 'cosmiconfig';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import type { DataSculptConfig, JsonSchema } from '../types.js';
import { getLogger } from '../utils/logger.js';

export async function loadConfig(
  explicitPath?: string
): Promise<Partial<DataSculptConfig> | null> {
  const logger = getLogger();
  const explorer = cosmiconfig('datasculpt', {
    searchPlaces: [
      '.datasculptrc',
      '.datasculptrc.json',
      '.datasculptrc.yaml',
      '.datasculptrc.yml',
      '.datasculptrc.js',
      '.datasculptrc.cjs',
      '.datasculptrc.mjs',
      'datasculpt.config.json',
      'datasculpt.config.yaml',
      'datasculpt.config.yml',
      'datasculpt.config.js',
      'datasculpt.config.cjs',
      'datasculpt.config.mjs',
    ],
  });

  try {
    const result = explicitPath
      ? await explorer.load(explicitPath)
      : await explorer.search();
    if (!result) return null;
    logger.debug({ path: result.filepath }, 'config loaded');
    return result.config as Partial<DataSculptConfig>;
  } catch (err) {
    logger.error({ err }, 'failed to load config');
    throw err;
  }
}

export async function loadSchemaFile(path: string): Promise<JsonSchema> {
  const content = readFileSync(resolve(path), 'utf-8');
  if (path.endsWith('.json')) {
    return JSON.parse(content);
  }
  if (path.endsWith('.yaml') || path.endsWith('.yml')) {
    return parse(content) as JsonSchema;
  }
  throw new Error(`Unsupported schema file format: ${path}`);
}

export function mergeConfig(
  base: Partial<DataSculptConfig>,
  overrides: Partial<DataSculptConfig>
): DataSculptConfig {
  const merged: DataSculptConfig = {
    schema: overrides.schema ?? base.schema!,
    count: overrides.count ?? base.count ?? 10,
    seed: overrides.seed ?? base.seed,
    output: { ...base.output, ...overrides.output } as DataSculptConfig['output'],
    plugins: [
      ...(base.plugins ?? []),
      ...(overrides.plugins ?? []),
    ],
    locale: overrides.locale ?? base.locale ?? 'en',
    distribution: {
      ...base.distribution,
      ...overrides.distribution,
    },
  };
  return merged;
}