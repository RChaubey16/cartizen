/**
 * Commit rules (see CLAUDE.md):
 * - Conventional Commits: type(scope): subject
 * - Single line only: no body, no footer, no Co-Authored-By trailers
 */
const noTrailers = ({ raw }) => {
  const lines = (raw ?? '')
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'));
  if (lines.length > 1) {
    return [false, 'commit message must be a single line (no body, footer or trailers)'];
  }
  if (/co-authored-by:/i.test(raw ?? '')) {
    return [false, 'Co-Authored-By trailers are not allowed'];
  }
  return [true];
};

/** @type {import('@commitlint/types').UserConfig} */
export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [{ rules: { 'single-line': noTrailers } }],
  rules: {
    'single-line': [2, 'always'],
    'body-empty': [2, 'always'],
    'footer-empty': [2, 'always'],
    'header-max-length': [2, 'always', 72],
    'subject-case': [2, 'always', 'lower-case'],
    'scope-enum': [
      2,
      'always',
      [
        'web',
        'api',
        'mcp',
        'db',
        'contracts',
        'config',
        'shared',
        'infra',
        'ci',
        'design',
        'deps',
        'catalog',
        'search',
        'cart',
        'checkout',
        'orders',
        'identity',
        'users',
        'admin',
        'payments',
        'inventory',
        'reviews',
        'observability',
      ],
    ],
  },
};
