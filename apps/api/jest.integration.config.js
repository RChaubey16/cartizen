import { createJestConfig } from '@cartizen/config/jest';

/** Integration tests run against real Postgres and Redis started by Testcontainers. */
export default createJestConfig({
  testMatch: ['<rootDir>/test/**/*.int-spec.ts'],
  globalSetup: '<rootDir>/test/setup/global-setup.ts',
  globalTeardown: '<rootDir>/test/setup/global-teardown.ts',
  testTimeout: 60_000,
});
