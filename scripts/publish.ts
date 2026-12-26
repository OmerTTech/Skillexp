import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
/** Uploads dist-hosted to the gh-pages branch. Only the built app is uploaded: no source code, no .env, no learning data. */
const repo = process.env.SKILLEXP_REPO ?? 'OmerTTech/skillexp';
const dir = mkdtempSync(join(tmpdir(), 'skillexp-'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
try {
  git('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'clone', '-q', '--depth', '1', '-b', 'gh-pages', `https://github.com/${repo}.git`, '.');
  for (const f of readdirSync(dir)) if (f !== '.git') rmSync(join(dir, f), { recursive: true });
  cpSync('dist-hosted', dir, { recursive: true });
  git('config', 'core.autocrlf', 'false');
  git('config', 'user.name', 'Skillexp');
  git('config', 'user.email', git('log', '-1', '--format=%ae'));
  git('add', '-A');
  if (!git('status', '--porcelain')) console.log('Nothing changed.');
  else {
    git('commit', '-q', '-m', process.argv[2] ?? 'Update the published app');
    git('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '-q', 'origin', 'gh-pages');
    console.log('Uploaded. The site changes within a minute or two.');
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
