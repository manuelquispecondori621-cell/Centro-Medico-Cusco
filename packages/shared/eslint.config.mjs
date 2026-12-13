import { createBaseConfig } from '@clinica/config/eslint/base';

export default createBaseConfig({
  ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
});
