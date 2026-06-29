import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { initLogger, getLogger } from '../utils/logger.js';
import { generate, validateSchema } from '../core/engine.js';
import { GeneratorRegistry } from '../core/generator-registry.js';
import { loadConfig, mergeConfig } from '../core/config-loader.js';
import { parseTypescriptFile } from '../core/typescript-parser.js';
import type { DataSculptConfig, SchemaDefinition } from '../types.js';

function readPkgVersion(): string {
  try {
    const pkgPath = new URL('../../package.json', import.meta.url);
    return JSON.parse(readFileSync(fileURLToPath(pkgPath), 'utf-8')).version;
  } catch {
    return '0.0.0';
  }
}
const pkgVersion = readPkgVersion();

function toSchemaDefinition(
  schemaPath: string,
  flags: { typescript?: boolean; rootType?: string }
): SchemaDefinition {
  const ext = schemaPath.toLowerCase();
  if (flags.typescript || ext.endsWith('.ts')) {
    return { type: 'typescript', source: schemaPath, rootType: flags.rootType };
  }
  // inline JSON?
  try {
    const inline = JSON.parse(schemaPath);
    return { type: 'json-schema', source: schemaPath, definition: inline };
  } catch {
    return { type: 'json-schema', source: schemaPath };
  }
}

export async function run(argv: string[]): Promise<void> {
  const program = new Command();

  function collect(value: string, previous: string[]): string[] {
    return [...(previous ?? []), value];
  }

  program
    .name('datasculpt')
    .description('Generate realistic synthetic datasets from schemas')
    .version(pkgVersion)
    .option('-L, --log-level <level>', 'log level: trace|debug|info|warn|error', 'info');

  program
    .command('generate <schema>')
    .description('Generate data from a JSON schema or TypeScript interface file')
    .option('-n, --count <n>', 'number of records', '10')
    .option('-o, --output <path>', 'output file path')
    .option('-f, --format <fmt>', 'output format: json|csv|ndjson|postgres|sqlite|mongodb')
    .option('-s, --seed <n>', 'random seed for reproducibility')
    .option('--ts', 'treat input as TypeScript interface')
    .option('--root-type <name>', 'TypeScript interface name to use')
    .option('--locale <locale>', 'locale for faker (e.g. en, de, fr)', 'en')
    .option('--table <name>', 'table/collection name for database outputs')
    .option('--connection <conn>', 'database connection string')
    .option('--mode <mode>', 'database write mode: create|append|truncate', 'create')
    .option('--null-probability <p>', 'probability 0-1 of null for optional fields')
    .option('-c, --config <path>', 'path to config file')
    .option('-p, --plugin <name>', 'plugin name or path (repeatable)', collect, [])
    .option('-q, --quiet', 'suppress output')
    .action(async (schemaPath: string, opts: Record<string, any>) => {
      initLogger(opts.quiet ? 'error' : program.opts().logLevel);
      const logger = getLogger();

      try {
        // Start from config file (if any)
        let cfg: Partial<DataSculptConfig> = {};
        if (opts.config) {
          cfg = (await loadConfig(opts.config)) ?? {};
        } else {
          const searched = await loadConfig();
          if (searched) cfg = searched;
        }

        const schema = toSchemaDefinition(schemaPath, {
          typescript: opts.ts,
          rootType: opts.rootType,
        });

        const overrides: Partial<DataSculptConfig> = {
          schema,
          count: opts.count ? parseInt(opts.count, 10) : undefined,
          seed: opts.seed ? parseInt(opts.seed, 10) : undefined,
          locale: opts.locale,
        };

        if (opts.format || opts.output || opts.table || opts.connection) {
          overrides.output = {
            format: (opts.format ?? 'json') as DataSculptConfig['output']['format'],
            file: opts.output,
            table: opts.table,
            connectionString: opts.connection,
            mode: opts.mode as DataSculptConfig['output']['mode'],
          };
        }

        if (opts.nullProbability) {
          overrides.distribution = {
            nullProbability: parseFloat(opts.nullProbability),
          };
        }

        if (opts.plugin && opts.plugin.length > 0) {
          overrides.plugins = opts.plugin.map((name: string) => ({ name }));
        }

        const finalConfig = mergeConfig(cfg, overrides);

        if (!finalConfig.output?.format) {
          finalConfig.output = {
            format: 'json',
            file: opts.output ?? 'output.json',
          };
        }
        if (!finalConfig.output.file && ['json', 'csv', 'ndjson'].includes(finalConfig.output.format)) {
          finalConfig.output.file = `output.${finalConfig.output.format}`;
        }

        const result = await generate(finalConfig);
        if (!opts.quiet) {
          logger.info(
            `Generated ${result.count} records -> ${result.outputPath ?? result.format} (${result.durationMs}ms)`
          );
        }
      } catch (err) {
        logger.error(
          { err },
          err instanceof Error ? err.message : 'generation failed'
        );
        process.exitCode = 1;
      }
    });

  program
    .command('validate <schema>')
    .description('Validate a schema without generating data')
    .option('--ts', 'treat input as TypeScript interface')
    .option('--root-type <name>', 'TypeScript interface name to use')
    .action(async (schemaPath: string, opts: { ts?: boolean; rootType?: string }) => {
      initLogger(program.opts().logLevel);
      const logger = getLogger();
      const schema = toSchemaDefinition(schemaPath, opts);
      const result = await validateSchema(schema);
      if (result.valid) {
        logger.info('Schema is valid');
      } else {
        logger.error('Schema is invalid:');
        for (const e of result.errors) logger.error(`  - ${e}`);
        process.exitCode = 1;
      }
    });

  program
    .command('list-plugins')
    .description('List available generators')
    .action(() => {
      initLogger(program.opts().logLevel);
      const registry = new GeneratorRegistry();
      const gens = registry.list();
      const logger = getLogger();
      logger.info(`Available generators (${gens.length}):`);
      for (const g of gens) console.log(`  ${g}`);
    });

  program
    .command('list-generators')
    .description('List available generators (alias)')
    .action(() => {
      initLogger(program.opts().logLevel);
      const registry = new GeneratorRegistry();
      const gens = registry.list();
      console.log(`Available generators (${gens.length}):`);
      for (const g of gens) console.log(`  ${g}`);
    });

  program
    .command('init')
    .description('Scaffold a basic datasculpt config file')
    .option('-f, --format <fmt>', 'config format: json|yaml|js', 'json')
    .action(async (opts: { format: string }) => {
      initLogger(program.opts().logLevel);
      const logger = getLogger();
      const sample: DataSculptConfig = {
        schema: {
          type: 'json-schema',
          source: './schema.json',
        },
        count: 100,
        seed: 42,
        output: {
          format: 'json',
          file: './output.json',
        },
        locale: 'en',
      };
      const { writeFile } = await import('node:fs/promises');
      let content: string;
      let filename: string;
      switch (opts.format) {
        case 'yaml':
        case 'yml':
          content = (await import('yaml')).stringify(sample);
          filename = '.datasculptrc.yaml';
          break;
        case 'js':
          content = `export default ${JSON.stringify(sample, null, 2)};\n`;
          filename = 'datasculpt.config.js';
          break;
        default:
          content = JSON.stringify(sample, null, 2);
          filename = '.datasculptrc.json';
      }
      await writeFile(resolve(process.cwd(), filename), content, 'utf-8');
      logger.info(`Created ${filename}`);
    });

  program
    .command('parse-ts <file>')
    .description('Parse a TypeScript interface file and print detected fields')
    .option('--root-type <name>', 'interface name')
    .action(async (file: string, opts: { rootType?: string }) => {
      initLogger(program.opts().logLevel);
      const parsed = await parseTypescriptFile(file, opts.rootType);
      console.log(`Interface: ${parsed.name}`);
      for (const [name, f] of Object.entries(parsed.fields)) {
        console.log(`  ${name}: ${f.type}${f.required ? '' : '?'}${f.faker ? ` (faker: ${f.faker})` : ''}`);
      }
    });

  program
    .command('serve')
    .description('Start the REST API server and web UI')
    .option('-H, --host <host>', 'host', process.env.DATASCULPT_API_HOST ?? '127.0.0.1')
    .option('-p, --port <port>', 'port', process.env.DATASCULPT_API_PORT ?? '4310')
    .option('--db <path>', 'sqlite path for API state', ':memory:')
    .action(async (opts: { host: string; port: string; db: string }) => {
      initLogger(program.opts().logLevel);
      const { createServer } = await import('../api/server.js');
      await createServer({
        host: opts.host,
        port: parseInt(opts.port, 10),
        dbPath: opts.db,
      });
      const logger = getLogger();
      logger.info(`DataSculpt API running at http://${opts.host}:${opts.port}`);
    });

  await program.parseAsync(argv, { from: 'node' });
}