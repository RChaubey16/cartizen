/**
 * Builds the shared Jest config for ESM TypeScript packages.
 * Run Jest with NODE_OPTIONS="--experimental-vm-modules --disable-warning=ExperimentalWarning".
 * Tests import globals explicitly: `import { describe, it, expect } from '@jest/globals'`.
 *
 * @param overrides - Settings to replace, e.g. `testMatch` for integration tests.
 * @returns The Jest configuration.
 */
export function createJestConfig(overrides = {}) {
  return {
    testEnvironment: 'node',
    extensionsToTreatAsEsm: ['.ts'],
    moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
    transform: {
      '^.+\\.ts$': ['ts-jest', { useESM: true, tsconfig: '<rootDir>/tsconfig.json' }],
    },
    testMatch: ['<rootDir>/src/**/*.spec.ts'],
    coverageDirectory: '<rootDir>/coverage',
    ...overrides,
  };
}
