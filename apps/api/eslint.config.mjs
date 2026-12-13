import { createNestConfig } from '@clinica/config/eslint/nestjs';

export default createNestConfig({
  ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
});
