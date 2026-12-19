import base from '@cartizen/config/eslint';
import jsdoc from 'eslint-plugin-jsdoc';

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
  {
    // Every service method is documented in the project format (see CLAUDE.md):
    // description, blank line, `@param name - …` for each parameter, one `@returns`.
    files: ['**/*.service.ts'],
    plugins: { jsdoc },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: {
      'jsdoc/require-jsdoc': [
        'error',
        {
          checkConstructors: false,
          require: { MethodDefinition: true, ClassDeclaration: false, FunctionDeclaration: false },
        },
      ],
      'jsdoc/require-description': ['error', { contexts: ['MethodDefinition'] }],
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
  },
];
