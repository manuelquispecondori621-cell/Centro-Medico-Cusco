import globals from 'globals';
import nextPlugin from '@next/eslint-plugin-next';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import { createBaseConfig } from './base.mjs';

export function createNextConfig(options = {}) {
  return [
    ...createBaseConfig(options),
    {
      files: ['**/*.{ts,tsx,js,jsx,mjs}'],
      plugins: {
        '@next/next': nextPlugin,
        react: reactPlugin,
        'react-hooks': reactHooksPlugin,
      },
      languageOptions: {
        globals: {
          ...globals.browser,
          ...globals.node,
          ...globals.jest,
        },
        parserOptions: {
          ecmaFeatures: {
            jsx: true,
          },
        },
      },
      settings: {
        react: {
          version: 'detect',
        },
      },
      rules: {
        ...reactHooksPlugin.configs.recommended.rules,
        ...nextPlugin.configs.recommended.rules,
        ...nextPlugin.configs['core-web-vitals'].rules,
        'react/react-in-jsx-scope': 'off',
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: '@prisma/client',
                message:
                  'Architectural violation: apps/web must never access Prisma or PostgreSQL directly. Use apps/api HTTP endpoints.',
              },
              {
                name: 'pg',
                message:
                  'Architectural violation: apps/web must never connect directly to PostgreSQL.',
              },
              {
                name: 'minio',
                message:
                  'Architectural violation: apps/web must never access private MinIO buckets directly. Request access via apps/api.',
              },
            ],
          },
        ],
      },
    },
  ];
}
