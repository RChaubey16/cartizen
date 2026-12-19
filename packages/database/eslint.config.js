import base from '@cartizen/config/eslint';

export default [
  ...base,
  { ignores: ['src/generated/**'] },
  // Seed and other CLI scripts report progress on the console.
  { files: ['prisma/**/*.ts'], rules: { 'no-console': 'off' } },
];
