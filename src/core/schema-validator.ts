import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import type { AnySchema } from 'ajv';
import type { FieldDefinition, JsonSchema } from '../types.js';

const ajv = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true });
addFormats(ajv);

export function validateJsonSchema(schema: unknown): {
  valid: boolean;
  errors: string[];
} {
  try {
    ajv.compile(schema as AnySchema);
    return { valid: true, errors: [] };
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}

export function validateDataAgainstSchema(
  schema: JsonSchema,
  data: unknown
): { valid: boolean; errors: string[] } {
  try {
    const validate = ajv.compile(schema as AnySchema);
    const ok = validate(data) as boolean;
    return {
      valid: ok,
      errors: validate.errors
        ? validate.errors.map(
            (e) => `${e.instancePath || '/'}: ${e.message ?? ''}`
          )
        : [],
    };
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}

export function jsonSchemaToFieldDefinitions(
  schema: JsonSchema
): Record<string, FieldDefinition> {
  const props = schema.properties ?? {};
  const required = new Set(schema.required ?? []);
  const out: Record<string, FieldDefinition> = {};

  for (const [name, sub] of Object.entries(props)) {
    out[name] = convertProperty(name, sub, required.has(name));
  }
  return out;
}

function convertProperty(
  name: string,
  schema: JsonSchema,
  required: boolean
): FieldDefinition {
  const type =
    typeof schema.type === 'string' ? schema.type : schema.type?.[0] ?? 'string';

  const field: FieldDefinition = {
    name,
    type,
    required,
    format: schema.format,
    faker: typeof schema.faker === 'string' ? schema.faker : undefined,
    enum: schema.enum as unknown[] | undefined,
    minimum: schema.minimum,
    maximum: schema.maximum,
    exclusiveMinimum: schema.exclusiveMinimum,
    exclusiveMaximum: schema.exclusiveMaximum,
    minLength: schema.minLength,
    maxLength: schema.maxLength,
    pattern: schema.pattern,
    xForeignKey:
      typeof (schema as Record<string, unknown>)['x-foreign-key'] === 'string'
        ? ((schema as Record<string, unknown>)['x-foreign-key'] as string)
        : undefined,
    ref: schema.$ref,
  };

  if (schema.properties) {
    field.properties = {};
    const subRequired = new Set(schema.required ?? []);
    for (const [k, v] of Object.entries(schema.properties)) {
      field.properties[k] = convertProperty(k, v, subRequired.has(k));
    }
  }
  if (schema.items && !Array.isArray(schema.items)) {
    field.items = convertProperty(name + '[]', schema.items, true);
  }
  return field;
}