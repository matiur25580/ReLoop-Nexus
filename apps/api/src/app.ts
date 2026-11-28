import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { createRequire } from 'node:module';
import { env } from './config/env.js';
const require = createRequire(import.meta.url);
const pinoHttp = require('pino-http') as (options: { level: string }) => express.RequestHandler;

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(pinoHttp({ level: env.LOG_LEVEL }));
app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'reloop-nexus-api', timestamp: new Date().toISOString() });
});
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } });
});
const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const message = env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : String(error);
  res.status(500).json({ error: { code: 'INTERNAL_SERVER_ERROR', message } });
};
app.use(errorHandler);
