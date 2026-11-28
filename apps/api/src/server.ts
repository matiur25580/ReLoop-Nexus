import mongoose from 'mongoose';
import { app } from './app.js';
import { env } from './config/env.js';
async function start(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const server = app.listen(env.API_PORT, env.API_HOST, () => {
    console.info(`ReLoop Nexus API listening on http://${env.API_HOST}:${env.API_PORT}`);
  });
  const shutdown = async (signal: string): Promise<void> => {
    console.info(`${signal} received; shutting down gracefully`);
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
start().catch((error: unknown) => { console.error('API startup failed:', error); process.exit(1); });
