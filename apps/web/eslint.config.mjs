import { createNextConfig } from '@clinica/config/eslint/nextjs';

export default createNextConfig({
  ignores: ['.next/**', 'out/**', 'node_modules/**', 'coverage/**', 'next-env.d.ts'],
});
