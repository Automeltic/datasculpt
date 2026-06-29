import type { GeneratorFunction, GeneratorPlugin } from '../types.js';
import { builtinGenerators, getGenerator } from '../generators/builtin.js';
import type { FieldDefinition } from '../types.js';

export class GeneratorRegistry {
  private generators: Map<string, GeneratorFunction> = new Map();
  private plugins: GeneratorPlugin[] = [];

  constructor() {
    for (const [k, v] of Object.entries(builtinGenerators)) {
      this.generators.set(k, v);
    }
  }

  register(name: string, fn: GeneratorFunction): void {
    this.generators.set(name, fn);
  }

  registerPlugin(plugin: GeneratorPlugin): void {
    this.plugins.push(plugin);
    for (const [name, gen] of Object.entries(plugin.generators)) {
      this.generators.set(name, gen);
    }
  }

  getPlugins(): GeneratorPlugin[] {
    return [...this.plugins];
  }

  list(): string[] {
    return [...this.generators.keys()].sort();
  }

  resolve(field: FieldDefinition): GeneratorFunction {
    // Check faker: directive first
    if (field.faker && this.generators.has(field.faker)) {
      return this.generators.get(field.faker)!;
    }
    // Use built-in resolver (format, enum, type)
    const fn = getGenerator(field);
    // If faker: directive and not registered, try faker path lookup via builtin resolver
    if (field.faker && !this.generators.has(field.faker)) {
      // getGenerator already handles faker path
      return fn;
    }
    return fn;
  }
}

export const defaultRegistry = new GeneratorRegistry();