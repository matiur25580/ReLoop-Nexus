import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { createRequire } from 'node:module';
import { env } from './config/env.js';
import { ZodError } from 'zod';
import { authRouter } from './routes/auth.js';
import { organizationRouter } from './routes/organizations.js';
import { registryRouter } from './routes/registry.js';
import { catalogRouter } from './routes/catalog.js';
import { lifecycleRouter } from './routes/lifecycle.js';
import { passportRouter, publicPassportRouter } from './routes/passports.js';
import { qualityRouter } from './routes/quality.js';
import { operationsRouter } from './routes/operations.js';
import { recoveryRouter } from './routes/recovery.js';
import { sustainabilityRouter } from './routes/sustainability.js';
import { adminRouter } from './routes/admin.js';

const require = createRequire(import.meta.url);
const pinoHttp = require('pino-http') as (options: { level: string }) => express.RequestHandler;

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use(pinoHttp({ level: env.LOG_LEVEL }));

app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'reloop-nexus-api', timestamp: new Date().toISOString() });
});

app.use('/api/v1/public/passports', publicPassportRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/organizations', organizationRouter);
app.use('/api/v1/organizations/:organizationId', registryRouter);
app.use('/api/v1/organizations/:organizationId/catalog', catalogRouter);
app.use('/api/v1/organizations/:organizationId/lifecycle', lifecycleRouter);
app.use('/api/v1/organizations/:organizationId/passports', passportRouter);
app.use('/api/v1/organizations/:organizationId/quality', qualityRouter);
app.use('/api/v1/organizations/:organizationId/operations', operationsRouter);
app.use('/api/v1/organizations/:organizationId/recovery', recoveryRouter);
app.use('/api/v1/organizations/:organizationId/sustainability', sustainabilityRouter);
app.use('/api/v1/organizations/:organizationId/admin', adminRouter);

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } });
});

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'The request contains invalid fields.', details: error.flatten().fieldErrors } });
    return;
  }
  const candidate = error as { status?: number; code?: string; message?: string };
  const duplicateKey = (error as { code?: number }).code === 11000;
  const status = duplicateKey ? 409 : typeof candidate.status === 'number' ? candidate.status : 500;
  const code = duplicateKey ? 'RESOURCE_ALREADY_EXISTS' : candidate.code ?? (status === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR');
  const message = duplicateKey ? 'A record with one of these unique values already exists.' : status >= 500 && env.NODE_ENV === 'production'
    ? 'An unexpected error occurred.'
    : candidate.message ?? String(error);
  res.status(status).json({ error: { code, message } });
};
app.use(errorHandler);
