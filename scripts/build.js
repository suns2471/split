// Copies site/ to dist/, stamps the build number and lists the files to keep offline.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const sha = (process.env.GITHUB_SHA || execSync('git rev-parse HEAD').toString()).slice(0, 7);
const build = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${sha}`;
rmSync('dist', { recursive: true, force: true });
cpSync('site', 'dist', { recursive: true });
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replace(/^dist\//, ''))
  .filter((f) => f !== 'sw.js' && f !== 'index.html');
const swap = (file, pairs) => {
  let t = readFileSync(file, 'utf8');
  for (const [a, b] of pairs) { if (!t.includes(a)) throw new Error(`${a} not found in ${file}`); t = t.replace(a, b); }
  writeFileSync(file, t);
};
swap('dist/sw.js', [["'__BUILD__'", JSON.stringify(build)], ["['__FILES__']", JSON.stringify(['./', ...files])]]);
swap('dist/index.html', [["SPLIT_BUILD = ''", `SPLIT_BUILD = '${build}'`]]);
console.log(`Built ${build}: ${files.length + 1} files`);
