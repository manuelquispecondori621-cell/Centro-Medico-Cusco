import globals from 'globals';
import { createBaseConfig } from './base.mjs';

export function createNestConfig(options = {}) {
  return [
    ...createBaseConfig(options),
    {
      languageOptions: {
        globals: {
          ...globals.node,
          ...globals.jest,
        },
      },
      rules: {
        // NestJS DI metadata requires runtime value imports for classes injected in constructors
        '@typescript-eslint/consistent-type-imports': 'off',
      },
    },
  ];
}
