import globals from 'globals';
import { createBaseConfig } from './packages/config/eslint/base.mjs';

export default [
  ...createBaseConfig({
    ignores: [
      'apps/**',
      'packages/**',
      'node_modules/**',
      'dist/**',
      '.next/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
    ],
  }),
  {
    files: ['tests/**/*.ts', 'prisma/**/*.ts', 'playwright.config.ts', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
    },
  },
];
