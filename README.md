# DataSculpt

[![CI](https://github.com/your-org/datasculpt/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/datasculpt/actions)

> Modern Node.js CLI for generating realistic synthetic datasets from JSON schemas or TypeScript interfaces.

DataSculpt ingests JSON Schema (Draft-07) or TypeScript interface files and produces large volumes of realistic data using [@faker-js/faker](https://fakerjs.dev/). It supports custom generator plugins, multiple output formats (JSON, CSV, NDJSON), direct database insertion (PostgreSQL, SQLite, MongoDB), deterministic seeding for reproducibility, and a built-in REST API + web UI for on-demand generation.

## Features

- **Schema-driven** — Define your data shape once with JSON Schema or TypeScript interfaces.
- **100+ built-in generators** — Names, emails, UUIDs, dates, addresses, finance, commerce, and more.
- **Deterministic seeding** — Same seed + schema always produces identical output.
- **Streaming output** — Generate millions of records with low memory overhead.
- **Multiple outputs** — JSON, CSV, NDJSON, PostgreSQL, SQLite, MongoDB.
- **Nested objects & arrays** — Recursive generation for complex schemas.
- **Relationship resolution** — Foreign keys via `x-foreign-key` resolve to previously generated records.
- **Plugin system** — Load custom generators and hooks from local files or npm packages.
- **Config files** — `.datasculptrc` (JSON/YAML/JS) for reusable settings.
- **REST API & Web UI** — `datasculpt serve` starts a Fastify server with an embedded dashboard.
- **CI/CD friendly** — Silent mode (`-q`), exit codes, Docker image.

## Installation

```bash
npm install -g datasculpt
# or use without installing
npx datasculpt generate schema.json --count 100
```

### From source

```bash
git clone <repo>
cd datasculpt
npm install
npm run build
node dist/main.js --help
```

## Quickstart

Create a schema file `schema.json`:

```json
{
  "type": "object",
  "properties": {
    "id": { "type": "string", "format": "uuid" },
    "name": { "type": "string", "faker": "fullName" },
    "email": { "type": "string", "format": "email" },
    "age": { "type": "integer", "minimum": 18, "maximum": 99 },
    "role": { "type": "string", "enum": ["admin", "user", "editor"] },
    "createdAt": { "type": "string", "format": "date-time" }
  },
  "required": ["id", "name", "email"]
}
```

Generate 100 records to JSON:

```bash
datasculpt generate schema.json --count 100 --seed 42 --output users.json
```

Generate to CSV:

```bash
datasculpt generate schema.json --count 1000 -f csv -o users.csv
```

Generate to SQLite:

```bash
datasculpt generate schema.json --count 1000 -f sqlite --table users --connection ./app.db
```

## CLI Reference

```
datasculpt <command> [options]

Commands:
  generate <schema>     Generate data from a schema file
  validate <schema>     Validate a schema without generating
  list-generators       List all available generator names
  list-plugins          Alias for list-generators
  init                  Scaffold a datasculpt config file
  parse-ts <file>       Parse a TS interface and print detected fields
  serve                 Start the REST API server and web UI

Global options:
  -L, --log-level <level>   trace|debug|info|warn|error (default: info)

generate options:
  -n, --count <n>           Number of records (default: 10)
  -o, --output <path>       Output file path
  -f, --format <fmt>        json|csv|ndjson|postgres|sqlite|mongodb
  -s, --seed <n>            Random seed for reproducibility
  --ts                       Treat input as TypeScript interface
  --root-type <name>         TypeScript interface name to use
  --locale <locale>          Faker locale (default: en)
  --table <name>             Table/collection name (database outputs)
  --connection <conn>        Database connection string
  --mode <mode>              create|append|truncate (default: create)
  --null-probability <p>     0-1 chance optional fields are null
  -p, --plugin <name>        Plugin path/package (repeatable)
  -c, --config <path>        Path to config file
  -q, --quiet                Suppress log output
```

## TypeScript Interface Input

DataSculpt can parse TypeScript interfaces directly. Use JSDoc `faker:` tags to assign generators:

```typescript
export interface User {
  /** faker:uuid */
  id: string;
  /** faker:fullName */
  name: string;
  /** faker:email */
  email: string;
  age: number;
  isActive: boolean;
  createdAt: Date;
  profile: { bio: string; score: number };
  tags: string[];
}
```

```bash
datasculpt generate user.interface.ts --ts --root-type User --count 50 -o users.json
```

## Available Generators

Run `datasculpt list-generators` to see all 100+ built-in generators. Categories include:

- **Strings**: `string`, `word`, `sentence`, `uuid`, `ulid`, `slug`, `nanoid`, `hex`
- **Names**: `firstName`, `lastName`, `fullName`, `jobTitle`, `gender`, `bio`
- **Internet**: `email`, `username`, `url`, `domain`, `ip`, `ipv6`, `mac`, `jwt`, `emoji`
- **Location**: `city`, `country`, `state`, `streetAddress`, `zipCode`, `latitude`, `longitude`
- **Commerce**: `productName`, `price`, `department`, `isbn`
- **Company**: `companyName`, `catchPhrase`, `bs`
- **Finance**: `account`, `creditCard`, `iban`, `bic`, `currency`, `bitcoinAddress`
- **Dates**: `date`, `pastDate`, `futureDate`, `recentDate`, `birthdate`, `timestamp`
- **Numbers**: `number`, `integer`, `float`, `bigInt`
- **Colors**: `color`, `hexColor`, `rgbColor`, `hslColor`
- **System**: `fileName`, `filePath`, `mimeType`, `semver`, `cron`

### Using generators in schemas

Set the `faker` property on a field to use a specific generator:

```json
{ "type": "string", "faker": "fullName" }
```

Or use JSON Schema `format` for automatic resolution:

```json
{ "type": "string", "format": "email" }
{ "type": "string", "format": "uuid" }
{ "type": "string", "format": "date-time" }
```

## Plugins

Create a plugin (ESM module with default export):

```javascript
// my-plugin.js
export default {
  name: 'my-plugin',
  generators: {
    customId: (_field, ctx) => `ID-${String(ctx.index).padStart(6, '0')}`,
    evenNumber: (field, ctx) => {
      const min = field.minimum ?? 0;
      const max = field.maximum ?? 100;
      return Math.floor(ctx.rng() * ((max - min) / 2 + 1)) * 2 + min;
    }
  },
  hooks: {
    beforeGenerate: (config) => console.log('starting', config.count),
    afterGenerate: (records) => console.log('done', records.length)
  }
};
```

Use it:

```bash
datasculpt generate schema.json -p ./my-plugin.js --count 10
```

### Plugin Interface

```typescript
interface GeneratorPlugin {
  name: string;
  generators: Record<string, GeneratorFunction>;
  hooks?: {
    beforeGenerate?: (config: DataSculptConfig) => void;
    afterGenerate?: (records: unknown[]) => void;
  };
}

type GeneratorFunction = (field: FieldDefinition, context: GenerationContext) => unknown;
```

## Config Files

DataSculpt searches for `.datasculptrc`, `datasculpt.config.*` in JSON/YAML/JS formats:

```json
{
  "schema": { "type": "json-schema", "source": "./schema.json" },
  "count": 100,
  "seed": 42,
  "output": { "format": "json", "file": "./out.json" },
  "locale": "en",
  "plugins": [{ "name": "./my-plugin.js" }],
  "distribution": { "nullProbability": 0.1 }
}
```

Scaffold one with `datasculpt init`.

## Nested Objects, Arrays & Relationships

```json
{
  "type": "object",
  "properties": {
    "id": { "type": "string", "format": "uuid" },
    "name": { "type": "string", "faker": "fullName" },
    "address": {
      "type": "object",
      "properties": {
        "street": { "type": "string", "faker": "streetAddress" },
        "city": { "type": "string", "faker": "city" }
      }
    },
    "tags": { "type": "array", "items": { "type": "string", "faker": "word" } },
    "managerId": { "type": "string", "x-foreign-key": "id" }
  },
  "required": ["id", "name"]
}
```

The `x-foreign-key: "id"` directive makes `managerId` reference a previously generated record's `id` field.

## Database Outputs

### PostgreSQL

```bash
datasculpt generate schema.json -f postgres \
  --connection "postgresql://user:pass@localhost:5432/db" \
  --table users --count 1000
```

Or set `DATASCULPT_POSTGRES_URL` in your environment (see `.env.example`).

### SQLite

```bash
datasculpt generate schema.json -f sqlite \
  --connection ./data.db --table users --count 1000
```

### MongoDB

```bash
datasculpt generate schema.json -f mongodb \
  --connection "mongodb://localhost:27017/datasculpt" \
  --table users --count 1000
```

## REST API & Web UI

Start the server:

```bash
datasculpt serve --host 0.0.0.0 --port 4310
```

Open `http://localhost:4310` for the web UI (schema editor, generation dashboard, history).

### Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET`  | `/health` | Health check |
| `POST` | `/api/generate` | Start a generation job |
| `GET`  | `/api/jobs` | List all jobs |
| `GET`  | `/api/jobs/:id` | Get job status |
| `GET`  | `/api/jobs/:id/result` | Download job output |
| `POST` | `/api/schemas` | Store a schema |
| `GET`  | `/api/schemas` | List schemas |
| `GET`  | `/api/schemas/:id` | Get a schema |
| `DELETE` | `/api/schemas/:id` | Delete a schema |
| `GET`  | `/api/plugins` | List plugins & generators |
| `POST` | `/api/validate` | Validate a schema |

Example:

```bash
curl -X POST http://localhost:4310/api/generate \
  -H 'Content-Type: application/json' \
  -d '{
    "schema": {"type":"object","properties":{"id":{"type":"string","format":"uuid"},"name":{"type":"string","faker":"fullName"}},"required":["id","name"]},
    "count": 10,
    "seed": 42,
    "output": {"format":"json","file":"./out.json"}
  }'
```

## Programmatic API

```typescript
import { generate } from 'datasculpt';

const result = await generate({
  schema: {
    type: 'json-schema',
    source: 'inline',
    definition: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        name: { type: 'string', faker: 'fullName' }
      },
      required: ['id', 'name']
    }
  },
  count: 100,
  seed: 42,
  output: { format: 'json', file: './out.json' }
});
console.log(result);
```

## Determinism

When a `seed` is provided, output is fully reproducible across runs and machines. DataSculpt seeds both its internal PRNG (SplitMix32) and faker's RNG per-record. The "current time" used by date generators is also derived from the seed, ensuring dates are stable.

## Environment Variables

See [`.env.example`](.env.example) for all supported variables. Key ones:

- `DATASCULPT_LOG_LEVEL` — log level (default: `info`)
- `DATASCULPT_LOCALE` — default faker locale
- `DATASCULPT_POSTGRES_URL` — default PostgreSQL connection
- `DATASCULPT_MONGO_URL` — default MongoDB connection
- `DATASCULPT_SQLITE_PATH` — default SQLite path
- `DATASCULPT_API_HOST` / `DATASCULPT_API_PORT` — API server bind address

## Testing

```bash
npm test              # all tests
npm run test:unit    # unit only
npm run test:integration  # integration (API)
npm run test:e2e     # end-to-end CLI tests
```

## Docker

```bash
docker build -t datasculpt .
docker run -p 4310:4310 datasculpt
```

## License

MIT