import { serve } from '@hono/node-server';
import { app } from './app';
import { getEnv } from './lib/env';

const env = getEnv();

serve({ fetch: app.fetch, port: env.PORT, hostname: '0.0.0.0' }, (info) => {
  console.log(`Philsalon API listening on http://0.0.0.0:${info.port}`);
});
