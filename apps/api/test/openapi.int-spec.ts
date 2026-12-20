import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { createOpenApiDocument } from '../src/common/openapi/swagger.js';
import { createTestApp } from './helpers/create-test-app.js';

const SPEC_FILE = resolve(process.cwd(), '../../docs/api/openapi.json');

/**
 * Keeps docs/api/openapi.json in step with the API. After changing an endpoint, run
 * `pnpm --filter @cartizen/api openapi:export`, which runs this test in update mode.
 */
describe('OpenAPI spec', () => {
  it('matches docs/api/openapi.json', async () => {
    const app = await createTestApp();
    const spec = `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`;
    await app.close();
    if (process.env['UPDATE_OPENAPI'] === '1') {
      mkdirSync(dirname(SPEC_FILE), { recursive: true });
      writeFileSync(SPEC_FILE, spec);
    }
    const saved = existsSync(SPEC_FILE) ? readFileSync(SPEC_FILE, 'utf8') : '{}';
    expect(JSON.parse(saved)).toEqual(JSON.parse(spec));
  });
});
