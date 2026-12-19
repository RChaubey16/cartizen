import base from '@cartizen/config/eslint';

export default [
  ...base,
  {
    rules: {
      // Nest DI reads constructor parameter types at runtime (emitDecoratorMetadata),
      // so type-only imports of injected classes would break injection.
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
  {
    // CLI scripts talk to the operator through the console.
    files: ['src/cli/**'],
    rules: { 'no-console': 'off' },
  },
];
