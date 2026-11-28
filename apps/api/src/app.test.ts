import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from './app.js';
describe('API foundation', () => {
  it('returns a structured health response', async () => {
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'reloop-nexus-api' });
    expect(typeof response.body.timestamp).toBe('string');
  });
  it('returns a consistent not-found response', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
