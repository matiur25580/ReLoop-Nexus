import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './validation.js';

describe('identity input validation', () => {
  it('normalizes email addresses for registration', () => {
    const parsed = registerSchema.parse({
      fullName: 'Example User',
      email: 'EXAMPLE@EXAMPLE.COM',
      password: 'StrongPass123!',
      organizationName: 'Example Works',
    });
    expect(parsed.email).toBe('example@example.com');
  });

  it('requires strong passwords', () => {
    expect(registerSchema.safeParse({
      fullName: 'Example User',
      email: 'example@example.com',
      password: 'simplepassword',
      organizationName: 'Example Works',
    }).success).toBe(false);
  });

  it('normalizes email addresses at login', () => {
    expect(loginSchema.parse({ email: 'USER@EXAMPLE.COM', password: 'pass' }).email)
      .toBe('user@example.com');
  });
});
