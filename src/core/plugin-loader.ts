import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { GeneratorPlugin, PluginConfig } from '../types.js';
import { GeneratorRegistry } from './generator-registry.js';
import { getLogger } from '../utils/logger.js';

const require = createRequire(import.meta.url);

export async function loadPlugins(
  configs: PluginConfig[],
  registry: GeneratorRegistry
): Promise<GeneratorPlugin[]> {
  const logger = getLogger();
  const loaded: GeneratorPlugin[] = [];
  for (const cfg of configs) {
    try {
      const plugin = await loadPlugin(cfg);
      registry.registerPlugin(plugin);
      loaded.push(plugin);
      logger.debug({ name: plugin.name }, 'plugin registered');
    } catch (err) {
      logger.error(
        { err, name: cfg.name },
        'failed to load plugin'
      );
      throw err;
    }
  }
  return loaded;
}

async function loadPlugin(cfg: PluginConfig): Promise<GeneratorPlugin> {
  const logger = getLogger();
  const name = cfg.name;
  let mod: any;

  const localPath = resolve(process.cwd(), name);
  if (existsSync(localPath)) {
    mod = await import(pathToFileURL(localPath).href);
  } else if (existsSync(name + '.ts')) {
    mod = await import(pathToFileURL(resolve(process.cwd(), name + '.ts')).href);
  } else if (existsSync(name + '.js')) {
    mod = await import(pathToFileURL(resolve(process.cwd(), name + '.js')).href);
  } else if (existsSync(name + '.cjs')) {
    // CJS plugin
    mod = { default: require(resolve(process.cwd(), name + '.cjs')) };
  } else {
    try {
      mod = await import(name);
    } catch {
      throw new Error(
        `Plugin "${name}" not found as local file or npm package`
      );
    }
  }

  const plugin: GeneratorPlugin | undefined =
    mod.default ?? mod.plugin ?? mod[name];

  if (!plugin || typeof plugin !== 'object') {
    throw new Error(
      `Plugin "${name}" did not export a GeneratorPlugin (default export expected)`
    );
  }
  if (!plugin.name || !plugin.generators) {
    throw new Error(
      `Plugin "${name}" is missing required fields (name, generators)`
    );
  }
  logger.debug({ name: plugin.name }, 'plugin loaded');
  return plugin;
}