import Fastify, { type FastifyInstance } from 'fastify';
import { generate, validateSchema } from '../core/engine.js';
import { GeneratorRegistry } from '../core/generator-registry.js';
import { getLogger } from '../utils/logger.js';
import { ApiDatabase } from './db.js';
import { readFile } from 'node:fs/promises';
import type { DataSculptConfig, JsonSchema } from '../types.js';

export interface ServerOptions {
  host?: string;
  port?: number;
  dbPath?: string;
}

export async function createServer(opts: ServerOptions = {}): Promise<FastifyInstance> {
  const host = opts.host ?? process.env.DATASCULPT_API_HOST ?? '127.0.0.1';
  const port = opts.port ?? parseInt(process.env.DATASCULPT_API_PORT ?? '4310', 10);
  const apiDb = new ApiDatabase(opts.dbPath ?? ':memory:');

  const app = Fastify({ logger: false });

  // ---- Health ----
  app.get('/health', async () => ({ status: 'ok', uptime: process.uptime() }));

  // ---- Generate ----
  app.post<{
    Body: {
      schema?: JsonSchema;
      schemaId?: string;
      count?: number;
      seed?: number;
      output?: DataSculptConfig['output'];
      locale?: string;
    };
  }>('/api/generate', async (req, reply) => {
    const body = req.body ?? {};
    let schemaDef: JsonSchema | undefined = body.schema;
    let schemaId: string | undefined;
    if (body.schemaId) {
      const stored = apiDb.getSchema(body.schemaId);
      if (!stored) {
        return reply.code(404).send({ error: 'schema not found' });
      }
      schemaDef = JSON.parse(stored.definition);
      schemaId = stored.id;
    }
    if (!schemaDef) {
      return reply.code(400).send({ error: 'schema or schemaId required' });
    }
    const config: DataSculptConfig = {
      schema: { type: 'json-schema', source: 'inline', definition: schemaDef },
      count: body.count ?? 10,
      seed: body.seed,
      locale: body.locale ?? 'en',
      output: body.output ?? { format: 'json', file: './api-output.json' },
    };
    const job = apiDb.createJob(config, schemaId);
    // Run async
    setImmediate(async () => {
      try {
        const result = await generate(config);
        apiDb.completeJob(job.id, {
          outputPath: result.outputPath,
          recordCount: result.count,
        });
      } catch (err) {
        apiDb.failJob(job.id, err instanceof Error ? err.message : String(err));
      }
    });
    return reply.code(202).send({
      jobId: job.id,
      status: 'running',
      downloadUrl: `/api/jobs/${job.id}/result`,
    });
  });

  // ---- Jobs ----
  app.get('/api/jobs', async () => ({ jobs: apiDb.listJobs() }));

  app.get<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId',
    async (req, reply) => {
      const job = apiDb.getJob(req.params.jobId);
      if (!job) return reply.code(404).send({ error: 'job not found' });
      return job;
    }
  );

  app.get<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/result',
    async (req, reply) => {
      const job = apiDb.getJob(req.params.jobId);
      if (!job) return reply.code(404).send({ error: 'job not found' });
      if (job.status !== 'completed')
        return reply.code(409).send({ error: 'job not completed', status: job.status });
      if (!job.outputPath)
        return reply.code(404).send({ error: 'no output file' });
      try {
        const content = await readFile(job.outputPath, 'utf-8');
        return reply.type('application/json').send(content);
      } catch {
        return reply.code(404).send({ error: 'output file not found' });
      }
    }
  );

  // ---- Schemas ----
  app.post<{
    Body: { name: string; definition: JsonSchema };
  }>('/api/schemas', async (req, reply) => {
    const { name, definition } = req.body ?? {};
    if (!name || !definition) {
      return reply.code(400).send({ error: 'name and definition required' });
    }
    const rec = apiDb.createSchema(name, definition);
    return reply.code(201).send(rec);
  });

  app.get('/api/schemas', async () => ({ schemas: apiDb.listSchemas() }));

  app.get<{ Params: { id: string } }>('/api/schemas/:id', async (req, reply) => {
    const schema = apiDb.getSchema(req.params.id);
    if (!schema) return reply.code(404).send({ error: 'not found' });
    return schema;
  });

  app.delete<{ Params: { id: string } }>(
    '/api/schemas/:id',
    async (req, reply) => {
      const ok = apiDb.deleteSchema(req.params.id);
      return reply.code(ok ? 200 : 404).send({ success: ok });
    }
  );

  // ---- Plugins ----
  app.get('/api/plugins', async () => {
    const registry = new GeneratorRegistry();
    return {
      installed: apiDb.listPlugins(),
      available: registry.list(),
    };
  });

  // ---- Validate ----
  app.post<{
    Body: { schema: JsonSchema };
  }>('/api/validate', async (req, reply) => {
    const { schema } = req.body ?? {};
    if (!schema) return reply.code(400).send({ error: 'schema required' });
    const result = await validateSchema({
      type: 'json-schema',
      source: 'inline',
      definition: schema,
    });
    return result;
  });

  // ---- Static web UI ----
  app.get('/', async (_req, reply) => {
    try {
      const html = await renderWebUi();
      return reply.type('text/html').send(html);
    } catch {
      return reply.type('text/html').send('<h1>DataSculpt API</h1><p>Web UI not built.</p>');
    }
  });

  app.listen({ host, port });
  getLogger().info({ host, port }, 'API server listening');
  return app;
}

async function renderWebUi(): Promise<string> {
  // Inline HTML web UI to avoid a separate build step
  return WEB_UI_HTML;
}

const WEB_UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>DataSculpt</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; }
  .layout { display: flex; min-height: 100vh; }
  .sidebar { width: 240px; background: #1e293b; padding: 20px 0; border-right: 1px solid #334155; }
  .sidebar h1 { padding: 0 20px 20px; font-size: 20px; color: #38bdf8; border-bottom: 1px solid #334155; }
  .sidebar a { display: block; padding: 12px 20px; color: #cbd5e1; text-decoration: none; cursor: pointer; }
  .sidebar a:hover, .sidebar a.active { background: #334155; color: #38bdf8; }
  .main { flex: 1; padding: 30px; overflow: auto; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 20px; margin-bottom: 20px; }
  label { display: block; margin: 10px 0 4px; font-size: 13px; color: #94a3b8; }
  input, select, textarea { width: 100%; padding: 8px; background: #0f172a; border: 1px solid #475569; border-radius: 4px; color: #e2e8f0; font-size: 14px; }
  textarea { min-height: 200px; font-family: monospace; }
  button { padding: 10px 16px; background: #0ea5e9; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 14px; }
  button:hover { background: #0284c7; }
  button.danger { background: #dc2626; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #334155; }
  th { color: #94a3b8; font-size: 12px; text-transform: uppercase; }
  .status { padding: 2px 8px; border-radius: 12px; font-size: 11px; }
  .status.completed { background: #064e3b; color: #6ee7b7; }
  .status.running { background: #1e3a8a; color: #93c5fd; }
  .status.failed { background: #7f1d1d; color: #fca5a5; }
  .status.pending { background: #78350f; color: #fcd34d; }
  pre { background: #0f172a; padding: 12px; border-radius: 4px; overflow: auto; max-height: 400px; font-size: 12px; }
  .row { display: flex; gap: 12px; }
  .row > * { flex: 1; }
  .hidden { display: none; }
  a.link { color: #38bdf8; cursor: pointer; text-decoration: underline; }
</style>
</head>
<body>
<div class="layout">
  <div class="sidebar">
    <h1>DataSculpt</h1>
    <a class="nav" data-page="generate">Generate</a>
    <a class="nav" data-page="schemas">Schemas</a>
    <a class="nav" data-page="plugins">Plugins</a>
    <a class="nav" data-page="history">History</a>
  </div>
  <div class="main" id="content"></div>
</div>
<script>
const api = (path, opts) => fetch(path, opts).then(r => r.json());
const $ = (s) => document.querySelector(s);

const DEFAULT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string', faker: 'fullName' },
    email: { type: 'string', format: 'email' },
    age: { type: 'integer', minimum: 18, maximum: 99 },
    isActive: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' }
  },
  required: ['id', 'name', 'email']
};

function renderGenerate() {
  $('#content').innerHTML = \`
    <h2>Generate Data</h2>
    <div class="card">
      <label>Schema (JSON)</label>
      <textarea id="schema">\${JSON.stringify(DEFAULT_SCHEMA, null, 2)}</textarea>
      <div class="row">
        <div><label>Count</label><input type="number" id="count" value="10" /></div>
        <div><label>Seed</label><input type="number" id="seed" value="42" /></div>
        <div><label>Format</label>
          <select id="format"><option>json</option><option>csv</option><option>ndjson</option></select>
        </div>
        <div><label>Output file</label><input type="text" id="outfile" value="./api-output.json" /></div>
      </div>
      <p style="margin-top:12px"><button id="gen-btn">Generate</button></p>
      <div id="result"></div>
    </div>
  \`;
  $('#gen-btn').onclick = async () => {
    const schema = JSON.parse($('#schema').value);
    const body = {
      schema,
      count: parseInt($('#count').value),
      seed: parseInt($('#seed').value),
      output: { format: $('#format').value, file: $('#outfile').value }
    };
    const res = await api('/api/generate', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) });
    if (res.jobId) {
      $('#result').innerHTML = '<p>Job started: ' + res.jobId + '</p><p><a class="link" id="poll">Poll status</a></p>';
      $('#poll').onclick = () => pollJob(res.jobId);
      pollJob(res.jobId);
    } else {
      $('#result').innerHTML = '<pre>' + JSON.stringify(res, null, 2) + '</pre>';
    }
  };
}

async function pollJob(jobId) {
  const job = await api('/api/jobs/' + jobId);
  $('#result').innerHTML = '<p>Status: <span class="status ' + job.status + '">' + job.status + '</span></p>' +
    (job.recordCount !== null ? '<p>Records: ' + job.recordCount + '</p>' : '') +
    (job.outputPath ? '<p>Output: ' + job.outputPath + '</p>' : '') +
    (job.error ? '<p style="color:#fca5a5">Error: ' + job.error + '</p>' : '') +
    (job.status === 'completed' && job.outputPath && job.outputPath.endsWith('.json') ? '<p><a class="link" id="dl">Download result</a></p>' : '');
  const dl = document.getElementById('dl');
  if (dl) dl.onclick = async () => {
    const r = await fetch('/api/jobs/' + jobId + '/result');
    const data = await r.text();
    const w = window.open('', '_blank');
    w.document.write('<pre>' + data + '</pre>');
  };
  if (job.status === 'running' || job.status === 'pending') {
    setTimeout(() => pollJob(jobId), 1000);
  }
}

async function renderSchemas() {
  const data = await api('/api/schemas');
  $('#content').innerHTML = \`
    <h2>Schemas</h2>
    <div class="card">
      <h3>Save new schema</h3>
      <label>Name</label><input id="s-name" />
      <label>Definition (JSON)</label>
      <textarea id="s-def">\${JSON.stringify(DEFAULT_SCHEMA, null, 2)}</textarea>
      <p style="margin-top:12px"><button id="save-schema">Save</button></p>
    </div>
    <div class="card">
      <table><thead><tr><th>ID</th><th>Name</th><th>Created</th><th>Actions</th></tr></thead><tbody>
      \${data.schemas.map(s => '<tr><td>'+s.id.slice(0,8)+'</td><td>'+s.name+'</td><td>'+s.createdAt+'</td><td><a class="link del" data-id="'+s.id+'">delete</a></td></tr>').join('')}
      </tbody></table>
    </div>
  \`;
  $('#save-schema').onclick = async () => {
    await api('/api/schemas', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ name: $('#s-name').value, definition: JSON.parse($('#s-def').value) }) });
    renderSchemas();
  };
  document.querySelectorAll('.del').forEach(a => a.onclick = async (e) => {
    await api('/api/schemas/' + e.target.dataset.id, { method: 'DELETE' });
    renderSchemas();
  });
}

async function renderPlugins() {
  const data = await api('/api/plugins');
  $('#content').innerHTML = \`
    <h2>Plugins & Generators</h2>
    <div class="card">
      <h3>Installed plugins</h3>
      <table><thead><tr><th>Name</th><th>Package</th><th>Version</th></tr></thead><tbody>
      \${data.installed.length ? data.installed.map(p => '<tr><td>'+p.name+'</td><td>'+(p.packageName||'')+'</td><td>'+(p.version||'')+'</td></tr>').join('') : '<tr><td colspan=3>No plugins installed</td></tr>'}
      </tbody></table>
    </div>
    <div class="card">
      <h3>Available built-in generators (\${data.available.length})</h3>
      <pre>\${data.available.join(', ')}</pre>
    </div>
  \`;
}

async function renderHistory() {
  const data = await api('/api/jobs');
  $('#content').innerHTML = \`
    <h2>Generation History</h2>
    <div class="card">
      <table><thead><tr><th>ID</th><th>Status</th><th>Records</th><th>Started</th><th>Completed</th></tr></thead><tbody>
      \${data.jobs.length ? data.jobs.map(j => '<tr><td>'+j.id.slice(0,8)+'</td><td><span class="status '+j.status+'">'+j.status+'</span></td><td>'+(j.recordCount??'')+'</td><td>'+j.startedAt+'</td><td>'+(j.completedAt||'')+'</td></tr>').join('') : '<tr><td colspan=5>No jobs yet</td></tr>'}
      </tbody></table>
    </div>
  \`;
}

document.querySelectorAll('.nav').forEach(a => a.onclick = () => {
  document.querySelectorAll('.nav').forEach(n => n.classList.remove('active'));
  a.classList.add('active');
  const page = a.dataset.page;
  if (page === 'generate') renderGenerate();
  else if (page === 'schemas') renderSchemas();
  else if (page === 'plugins') renderPlugins();
  else if (page === 'history') renderHistory();
});
renderGenerate();
$('.nav').classList.add('active');
</script>
</body>
</html>`;