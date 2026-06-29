import { Project, type InterfaceDeclaration, type SourceFile, SyntaxKind, type PropertySignature } from 'ts-morph';
import type { FieldDefinition, JsonSchema } from '../types.js';

export interface ParsedInterface {
  name: string;
  fields: Record<string, FieldDefinition>;
}

export async function parseTypescriptFile(
  filePath: string,
  rootType?: string
): Promise<ParsedInterface> {
  const project = new Project({
    compilerOptions: {
      allowJs: true,
      declaration: false,
      skipLibCheck: true,
      noLib: true,
    },
    useInMemoryFileSystem: false,
  });
  const sourceFile = project.addSourceFileAtPath(filePath);
  const interfaces = sourceFile.getInterfaces();

  if (interfaces.length === 0) {
    throw new Error(`No interfaces found in ${filePath}`);
  }

  let target: InterfaceDeclaration;
  if (rootType) {
    const found = interfaces.find((i) => i.getName() === rootType);
    if (!found) {
      throw new Error(
        `Interface ${rootType} not found in ${filePath}. Available: ${interfaces
          .map((i) => i.getName())
          .join(', ')}`
      );
    }
    target = found;
  } else {
    target = interfaces[0];
  }

  const fields = convertInterface(target, sourceFile);
  return { name: target.getName() ?? 'Unknown', fields };
}

function convertInterface(
  iface: InterfaceDeclaration,
  sourceFile: SourceFile
): Record<string, FieldDefinition> {
  const out: Record<string, FieldDefinition> = {};
  for (const prop of iface.getProperties()) {
    const name = prop.getName();
    const type = prop.getType();
    const typeText = type.getText(prop);
    const required = !prop.hasQuestionToken();
    const fakerVal = extractFakerTag(prop);
    out[name] = tsTypeToField(name, type, typeText, required, fakerVal, sourceFile);
  }
  return out;
}

function extractFakerTag(prop: PropertySignature): string | undefined {
  const jsdocs = prop.getJsDocs();
  for (const doc of jsdocs) {
    const text = doc.getCommentText() ?? '';
    const m = text.match(/faker:\s*([a-zA-Z0-9_.]+)/);
    if (m) return m[1];
    for (const tag of doc.getTags()) {
      const tagText = tag.getCommentText?.() ?? tag.getText();
      const tm = tagText.match(/faker:\s*([a-zA-Z0-9_.]+)/);
      if (tm) return tm[1];
    }
  }
  return undefined;
}

function tsTypeToField(
  name: string,
  type: import('ts-morph').Type,
  typeText: string,
  required: boolean,
  faker: string | undefined,
  sourceFile: SourceFile
): FieldDefinition {
  const t = typeText.trim();

  // Array type
  if (t.endsWith('[]')) {
    const innerTypeText = t.slice(0, -2).trim();
    const innerType = type.getTypeArguments()[0];
    return {
      name: name + '[]',
      type: 'array',
      required,
      faker,
      items: tsTypeToField(name + '[]', innerType ?? type, innerTypeText, true, undefined, sourceFile),
    };
  }

  // Object / inline object / interface reference
  if (
    t.startsWith('{') ||
    t.startsWith('Record<') ||
    type.isObject()
  ) {
    // Try to resolve as interface
    const symbol = type.getAliasSymbol() ?? type.getSymbol();
    if (symbol) {
      const decls = symbol.getDeclarations();
      const ifaceDecl = decls.find((d) => d.getKind() === SyntaxKind.InterfaceDeclaration) as
        | InterfaceDeclaration
        | undefined;
      if (ifaceDecl) {
        const props = convertInterface(ifaceDecl, sourceFile);
        return { name, type: 'object', required, faker, properties: props };
      }
    }
    // Try to extract inline object properties from type's properties
    const props = type.getProperties();
    if (props.length > 0) {
      const fieldProps: Record<string, FieldDefinition> = {};
      for (const p of props) {
        const pType = p.getTypeAtLocation(p.getValueDeclarationOrThrow());
        const pTypeText = pType.getText(p.getValueDeclarationOrThrow());
        fieldProps[p.getName()] = tsTypeToField(
          p.getName(),
          pType,
          pTypeText,
          true,
          undefined,
          sourceFile
        );
      }
      return { name, type: 'object', required, faker, properties: fieldProps };
    }
    return { name, type: 'object', required, faker };
  }

  // Primitives
  if (t.startsWith('string')) {
    return { name, type: 'string', required, faker };
  }
  if (t.startsWith('number')) {
    return { name, type: 'number', required, faker };
  }
  if (t.startsWith('boolean')) {
    return { name, type: 'boolean', required, faker };
  }
  if (t === 'Date') {
    return { name, type: 'string', format: 'date-time', required, faker: faker ?? 'date' };
  }
  return { name, type: 'string', required, faker };
}

export function fieldsToJsonSchema(
  fields: Record<string, FieldDefinition>
): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const [k, f] of Object.entries(fields)) {
    const sub: JsonSchema = { type: f.type };
    if (f.format) sub.format = f.format;
    if (f.enum) sub.enum = f.enum;
    if (f.faker) (sub as Record<string, unknown>).faker = f.faker;
    if (f.minimum !== undefined) sub.minimum = f.minimum;
    if (f.maximum !== undefined) sub.maximum = f.maximum;
    if (f.minLength !== undefined) sub.minLength = f.minLength;
    if (f.maxLength !== undefined) sub.maxLength = f.maxLength;
    properties[k] = sub;
    if (f.required) required.push(k);
  }
  return {
    type: 'object',
    properties,
    required,
  };
}