import { defineConfig } from 'drizzle-kit';
import { loadApiEnv } from './src/db/loadEnv';

loadApiEnv();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
});
