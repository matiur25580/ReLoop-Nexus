import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../app.js';

describe('identity API boundaries', () => {
  it('rejects weak registration passwords with a validation response', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Example User',
      email: 'example@example.com',
      password: 'weak',
      organizationName: 'Example Works',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed login payloads without querying persistence', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({
      email: 'not-an-email',
      password: '',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires a bearer access token for organization endpoints', async () => {
    const response = await request(app).get('/api/v1/organizations');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
