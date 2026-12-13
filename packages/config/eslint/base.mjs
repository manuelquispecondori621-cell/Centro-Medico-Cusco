import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export function createBaseConfig(options = {}) {
  const ignores = options.ignores ?? ['dist/**', '.next/**', 'coverage/**', 'node_modules/**'];

  return [
    {
      ignores,
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      files: ['**/*.cjs'],
      languageOptions: {
        sourceType: 'commonjs',
        globals: {
          ...globals.node,
        },
      },
      rules: {
        '@typescript-eslint/no-require-imports': 'off',
      },
    },
    {
      rules: {
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
            caughtErrorsIgnorePattern: '^_',
          },
        ],
        '@typescript-eslint/consistent-type-imports': [
          'error',
          {
            prefer: 'type-imports',
            fixStyle: 'inline-type-imports',
          },
        ],
      },
    },
    prettierConfig,
  ];
}
