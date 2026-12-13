import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadDatabaseUrlFallback() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  for (const candidate of ['.env', '.env.example']) {
    const filePath = resolve(process.cwd(), candidate);
    if (!existsSync(filePath)) continue;
    const content = readFileSync(filePath, 'utf8');
    const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m);
    if (match?.[1]) {
      return match[1];
    }
  }

  return 'postgresql://clinica_app:local_validate_placeholder@127.0.0.1:5432/clinica_db?schema=public';
}

const isWin = process.platform === 'win32';
const prismaBin = resolve(process.cwd(), 'node_modules', '.bin', isWin ? 'prisma.cmd' : 'prisma');

execFileSync(prismaBin, ['validate', '--schema=prisma/schema.prisma'], {
  stdio: 'inherit',
  shell: isWin,
  env: {
    ...process.env,
    DATABASE_URL: loadDatabaseUrlFallback(),
  },
});
