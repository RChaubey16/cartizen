import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.factory.js';
import { loadConfig } from './config/app-config.js';

// Local development reads the repo-root .env. Production gets real environment variables.
const rootEnvFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (process.env['NODE_ENV'] !== 'production' && existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

const config = loadConfig();
const app = await createApp(config);
await app.listen(config.env.PORT, config.env.HOST);
