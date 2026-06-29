export type JsonSchema = {
  $id?: string;
  $ref?: string;
  type?: string | string[];
  format?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema | JsonSchema[];
  required?: string[];
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  faker?: string;
  [key: string]: unknown;
};

export interface SchemaDefinition {
  type: 'json-schema' | 'typescript';
  source: string;
  rootType?: string;
  definition?: JsonSchema;
}

export interface OutputConfig {
  format: 'json' | 'csv' | 'ndjson' | 'postgres' | 'sqlite' | 'mongodb';
  file?: string;
  connectionString?: string;
  table?: string;
  mode?: 'create' | 'append' | 'truncate';
}

export interface PluginConfig {
  name: string;
  options?: Record<string, unknown>;
}

export interface DistributionConfig {
  nullProbability?: number;
  fieldOverrides?: Record<
    string,
    { generator?: string; options?: Record<string, unknown> }
  >;
}

export interface DataSculptConfig {
  schema: SchemaDefinition;
  count: number;
  seed?: number;
  output: OutputConfig;
  plugins?: PluginConfig[];
  locale?: string;
  distribution?: DistributionConfig;
}

export interface FieldDefinition {
  name: string;
  type: string;
  format?: string;
  faker?: string;
  required: boolean;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  properties?: Record<string, FieldDefinition>;
  items?: FieldDefinition;
  ref?: string;
  xForeignKey?: string;
}

export interface GenerationContext {
  index: number;
  total: number;
  seed: number;
  locale: string;
  generated: Record<string, unknown[]>;
  rng: () => number;
  now: number;
}

export type GeneratorFunction = (
  field: FieldDefinition,
  context: GenerationContext
) => unknown;

export interface GeneratorPlugin {
  name: string;
  generators: Record<string, GeneratorFunction>;
  hooks?: {
    beforeGenerate?: (config: DataSculptConfig) => void;
    afterGenerate?: (records: unknown[]) => void;
  };
}

export interface OutputAdapter {
  write(records: Iterable<unknown>): Promise<void>;
  close?: () => Promise<void>;
}

export interface Logger {
  trace: (...args: unknown[]) => void;
  debug: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
  fatal: (...args: unknown[]) => void;
}