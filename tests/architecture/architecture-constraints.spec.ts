import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';

const ROOT = resolve(__dirname, '../..');

function walkFiles(
  dir: string,
  ignoredDirs = new Set(['node_modules', '.next', 'dist', '.git']),
): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (ignoredDirs.has(entry)) continue;
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...walkFiles(fullPath, ignoredDirs));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Enterprise Clinical Architecture Governance Constraints', () => {
  it('contains all required base directories', () => {
    const requiredDirs = [
      'apps/web',
      'apps/api',
      'packages/shared',
      'packages/validations',
      'packages/config',
      'infrastructure/docker',
      'infrastructure/postgres',
      'infrastructure/minio',
      'infrastructure/backups',
      'docs/architecture',
      'docs/database',
      'docs/security',
      'docs/operations',
      'scripts/backup',
      'scripts/restore',
      'scripts/maintenance',
      'prisma',
      'tests',
    ];

    for (const relDir of requiredDirs) {
      const absPath = join(ROOT, relDir);
      expect(existsSync(absPath)).toBe(true);
      expect(statSync(absPath).isDirectory()).toBe(true);
    }
  });

  it('contains zero PHP files anywhere in the repository', () => {
    const allFiles = walkFiles(ROOT);
    const phpFiles = allFiles.filter((filePath) => filePath.toLowerCase().endsWith('.php'));
    expect(phpFiles).toEqual([]);
  });

  it('enforces PostgreSQL strictly and forbids SQLite in Prisma schema', () => {
    const schemaPath = join(ROOT, 'prisma/schema.prisma');
    const schema = readFileSync(schemaPath, 'utf8');

    expect(schema).toMatch(/provider\s*=\s*"postgresql"/);
    expect(schema.toLowerCase()).not.toContain('sqlite');
  });

  it('prevents apps/web from connecting directly to PostgreSQL or MinIO', () => {
    const webPkg = JSON.parse(readFileSync(join(ROOT, 'apps/web/package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = {
      ...webPkg.dependencies,
      ...webPkg.devDependencies,
    };

    expect(allDeps['@prisma/client']).toBeUndefined();
    expect(allDeps['prisma']).toBeUndefined();
    expect(allDeps['pg']).toBeUndefined();
    expect(allDeps['minio']).toBeUndefined();

    const webSourceFiles = walkFiles(join(ROOT, 'apps/web/src'));
    for (const file of webSourceFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/from\s+['"]@prisma\/client['"]/);
      expect(content).not.toMatch(/from\s+['"]pg['"]/);
      expect(content).not.toMatch(/from\s+['"]minio['"]/);
    }
  });

  it('keeps backend as a modular monolith without microservice packages', () => {
    const apiPkg = JSON.parse(readFileSync(join(ROOT, 'apps/api/package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = {
      ...apiPkg.dependencies,
      ...apiPkg.devDependencies,
    };

    expect(allDeps['@nestjs/microservices']).toBeUndefined();
  });

  it('defines PostgreSQL and MinIO with persistent volumes and healthchecks in docker-compose.yml', () => {
    const rawCompose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
    const compose = yaml.load(rawCompose) as {
      services?: Record<
        string,
        {
          volumes?: string[];
          healthcheck?: { test?: unknown };
        }
      >;
      volumes?: Record<string, unknown>;
    };

    expect(compose.services?.['postgres']).toBeDefined();
    expect(compose.services?.['minio']).toBeDefined();
    expect(compose.services?.['postgres']?.healthcheck?.test).toBeDefined();
    expect(compose.services?.['minio']?.healthcheck?.test).toBeDefined();
    expect(compose.volumes?.['clinica_postgres_data']).toBeDefined();
    expect(compose.volumes?.['clinica_minio_data']).toBeDefined();
  });

  it('validates .env.example via verify-env.mjs', () => {
    const output = execFileSync(
      process.execPath,
      [join(ROOT, 'scripts/maintenance/verify-env.mjs'), '--example'],
      { encoding: 'utf8' },
    );

    expect(output).toContain('[OK]');
  });
});
