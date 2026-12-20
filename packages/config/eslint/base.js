import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Top-level `const name = () => …` / `function () {}` helpers, exported or not. */
const NAMED_FUNCTION_EXPRESSIONS = ['ArrowFunctionExpression', 'FunctionExpression'].flatMap(
  (kind) => [
    `Program > VariableDeclaration > VariableDeclarator > ${kind}`,
    `Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > ${kind}`,
  ],
);

/**
 * Every function and method is documented in the project format (see CLAUDE.md):
 * a description, one blank line, `@param name - …` for each parameter in order,
 * then exactly one `@returns`. Dependency-injection-only constructors are exempt.
 * Test files are exempt: their callbacks are test bodies, named by `it(...)`.
 */
const documentEveryFunction = {
  files: ['**/*.{ts,tsx,js,mjs}'],
  ignores: ['**/*.spec.ts', '**/*.int-spec.ts', '**/generated/**', '**/eslint.config.js'],
  plugins: { jsdoc },
  settings: { jsdoc: { mode: 'typescript' } },
  rules: {
    'jsdoc/require-jsdoc': [
      'error',
      {
        checkConstructors: false,
        require: { FunctionDeclaration: true, MethodDefinition: true, ClassDeclaration: false },
        contexts: NAMED_FUNCTION_EXPRESSIONS,
      },
    ],
    'jsdoc/require-description': [
      'error',
      {
        contexts: [
          'FunctionDeclaration',
          'MethodDefinition',
          'ArrowFunctionExpression',
          'FunctionExpression',
        ],
      },
    ],
    'jsdoc/require-param': ['error', { checkConstructors: false, checkDestructured: false }],
    'jsdoc/require-param-description': 'error',
    'jsdoc/require-param-type': 'off',
    'jsdoc/check-param-names': ['error', { checkDestructured: false }],
    'jsdoc/require-hyphen-before-param-description': ['error', 'always'],
    'jsdoc/require-returns': [
      'error',
      { checkConstructors: false, forceRequireReturn: true, forceReturnsWithAsync: true },
    ],
    'jsdoc/require-returns-description': 'error',
    'jsdoc/require-returns-type': 'off',
    'jsdoc/no-types': 'error',
    'jsdoc/check-tag-names': 'error',
    // Exactly one blank line between the description and the tags.
    'jsdoc/tag-lines': ['error', 'never', { startLines: 1 }],
  },
};

/**
 * Shared ESLint flat config for all Cartizen packages.
 * Packages extend this and add framework-specific rules.
 */
export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/.next-e2e/**',
      '**/.turbo/**',
      '**/coverage/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': 'warn',
    },
  },
  documentEveryFunction,
  prettier,
);
