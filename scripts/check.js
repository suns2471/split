// Fails on a syntax error in any script, so a broken file is never published.
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

for (const f of ['site/sw.js', ...readdirSync('site/js').map((n) => `site/js/${n}`)]) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
