import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { existsSync } from 'node:fs';
import type {
  DataSculptConfig,
  FieldDefinition,
  GeneratorPlugin,
  JsonSchema,
} from '../types.js';
import { getLogger } from '../utils/logger.js';
import { GeneratorRegistry } from './generator-registry.js';
import { loadPlugins } from './plugin-loader.js';
import { generateRecords } from './data-pipeline.js';
import { createOutputAdapter } from '../output/index.js';
import {
  jsonSchemaToFieldDefinitions,
  validateJsonSchema,
  validateDataAgainstSchema,
} from './schema-validator.js';
import { parseTypescriptFile, fieldsToJsonSchema } from './typescript-parser.js';

export interface GenerateResult {
  count: number;
  outputPath?: string;
  format: string;
  durationMs: number;
}

export async function generate(config: DataSculptConfig): Promise<GenerateResult> {
  const logger = getLogger();
  const start = Date.now();

  // 1. Load schema definition
  const fields = await resolveFields(config.schema);

  // 2. Validate schema
  const schemaForValidation = config.schema.definition ?? fieldsToJsonSchema(fields);
  const validation = validateJsonSchema(schemaForValidation);
  if (!validation.valid) {
    throw new Error(`Invalid schema: ${validation.errors.join(', ')}`);
  }

  // 3. Set up registry & plugins
  const registry = new GeneratorRegistry();
  const plugins: GeneratorPlugin[] = [];
  if (config.plugins && config.plugins.length > 0) {
    const loaded = await loadPlugins(config.plugins, registry);
    plugins.push(...loaded);
  }

  // 4. Run beforeGenerate hooks
  for (const p of plugins) {
    p.hooks?.beforeGenerate?.(config);
  }

  // 5. Generate records (streaming)
  const recordsIterable = generateRecords({
    fields,
    count: config.count,
    seed: config.seed,
    locale: config.locale,
    nullProbability: config.distribution?.nullProbability,
    fieldOverrides: config.distribution?.fieldOverrides,
    registry,
  });

  // 6. Write output
  const adapter = await createOutputAdapter(config.output);
  let count = 0;
  const allRecords: unknown[] = [];

  for (const record of recordsIterable) {
    allRecords.push(record);
    count++;
  }
  await adapter.write(allRecords);
  await adapter.close?.();

  // 7. Run afterGenerate hooks
  for (const p of plugins) {
    p.hooks?.afterGenerate?.(allRecords);
  }

  const durationMs = Date.now() - start;
  logger.info(
    { count, format: config.output.format, durationMs },
    'generation complete'
  );

  return {
    count,
    outputPath: config.output.file,
    format: config.output.format,
    durationMs,
  };
}

async function resolveFields(
  schema: DataSculptConfig['schema']
): Promise<Record<string, FieldDefinition>> {
  if (schema.type === 'json-schema') {
    let definition: JsonSchema;
    if (schema.definition) {
      definition = schema.definition;
    } else if (existsSync(schema.source)) {
      const content = await readFile(schema.source, 'utf-8');
      definition = extname(schema.source).match(/json/i)
        ? JSON.parse(content)
        : (await import('yaml')).parse(content);
    } else {
      definition = JSON.parse(schema.source);
    }
    return jsonSchemaToFieldDefinitions(definition);
  }
  if (schema.type === 'typescript') {
    const parsed = await parseTypescriptFile(schema.source, schema.rootType);
    return parsed.fields;
  }
  throw new Error(`Unknown schema type: ${schema.type as string}`);
}

export async function validateSchema(
  schema: DataSculptConfig['schema']
): Promise<{ valid: boolean; errors: string[] }> {
  if (schema.type === 'json-schema') {
    let definition: JsonSchema;
    if (schema.definition) {
      definition = schema.definition;
    } else if (existsSync(schema.source)) {
      const content = await readFile(schema.source, 'utf-8');
      definition = extname(schema.source).match(/json/i)
        ? JSON.parse(content)
        : (await import('yaml')).parse(content);
    } else {
      definition = JSON.parse(schema.source);
    }
    return validateJsonSchema(definition);
  }
  if (schema.type === 'typescript') {
    try {
      await parseTypescriptFile(schema.source, schema.rootType);
      return { valid: true, errors: [] };
    } catch (err) {
      return {
        valid: false,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  }
  return { valid: false, errors: ['unknown schema type'] };
}

export async function validateData(
  schema: DataSculptConfig['schema'],
  data: unknown
): Promise<{ valid: boolean; errors: string[] }> {
  if (schema.type !== 'json-schema') {
    throw new Error('Data validation only supported for json-schema');
  }
  let definition: JsonSchema;
  if (schema.definition) {
    definition = schema.definition;
  } else if (existsSync(schema.source)) {
    const content = await readFile(schema.source, 'utf-8');
    definition = extname(schema.source).match(/json/i)
      ? JSON.parse(content)
      : (await import('yaml')).parse(content);
  } else {
    definition = JSON.parse(schema.source);
  }
  return validateDataAgainstSchema(definition, data);
}