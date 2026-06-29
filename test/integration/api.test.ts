import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from '../../src/api/server.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;
const PORT = 4401;

beforeAll(async () => {
  app = await createServer({ host: '127.0.0.1', port: PORT, dbPath: ':memory:' });
});

afterAll(async () => {
  await app.close();
});

describe('API server', () => {
  it('responds to /health', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
  });

  it('lists plugins', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/plugins' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.available)).toBe(true);
    expect(body.available.length).toBeGreaterThan(10);
  });

  it('creates and retrieves a schema', async () => {
    const schema = {
      type: 'object',
      properties: { id: { type: 'string', format: 'uuid' } },
      required: ['id'],
    };
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/schemas',
      payload: { name: 'test', definition: schema },
    });
    expect(createRes.statusCode).toBe(201);
    const id = createRes.json().id;
    const getRes = await app.inject({ method: 'GET', url: `/api/schemas/${id}` });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().name).toBe('test');
  });

  it('validates a schema', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: { schema: { type: 'object', properties: { a: { type: 'string' } } } },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().valid).toBe(true);
  });

  it('starts a generation job', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate',
      payload: {
        schema: {
          type: 'object',
          properties: { id: { type: 'string', format: 'uuid' } },
          required: ['id'],
        },
        count: 5,
        seed: 42,
        output: { format: 'json', file: './test-api-out.json' },
      },
    });
    expect(res.statusCode).toBe(202);
    expect(res.json().jobId).toBeTruthy();
  });
});