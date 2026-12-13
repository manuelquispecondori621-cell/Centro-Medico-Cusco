const baseConfig = require('./packages/config/jest/base.cjs');

/** @type {import('jest').Config} */
module.exports = {
  ...baseConfig,
  rootDir: '.',
  modulePathIgnorePatterns: ['<rootDir>/apps/web/.next'],
  testMatch: ['<rootDir>/tests/architecture/**/*.spec.ts'],
};
