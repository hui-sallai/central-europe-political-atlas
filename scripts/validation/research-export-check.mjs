// Check mode for research exports: regenerates exports from a clean copy of HEAD in a temporary directory, exactly as
// CI does (REUSE_FROZEN_RESEARCH_OUTPUTS=1), and compares them with the committed src/data and public/research-data.
// Default mode is read-only. --release keeps only the verified run's ignored provenance for the package builder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PROVENANCE_FILE } from '../release/release-provenance.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const gitignored = (rel) => spawnSync('git', ['check-ignore', '-q', '--no-index', '--', rel], { cwd: root }).status === 0;
const release = process.argv.includes('--release');
const dirs = ['src/data', 'public/research-data', 'public/data/regional/v089/map-observations'];
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
if (release && (!process.env.GITHUB_RUN_ID || git('rev-parse', 'HEAD').trim() !== process.env.GITHUB_SHA
  || git('status', '--porcelain', '--', ...dirs))) {
  throw new Error('Release export requires the workflow revision and a clean data checkout.');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-export-check-'));
try {
  const archive = execFileSync('git', ['archive', '--format=tar', 'HEAD'], { cwd: root, maxBuffer: 2e9 });
  execFileSync('tar', ['-x', '-C', tmp], { input: archive, maxBuffer: 2e9 });
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
  // The archive already contains HEAD. Read each original once instead of starting git show per file.
  const tracked = git('ls-tree', '-rz', '--name-only', 'HEAD', '--', ...dirs).split('\0').filter(Boolean);
  const committed = new Map(tracked.map(rel => [rel, sha(fs.readFileSync(path.join(tmp, rel)))]));
  execFileSync(process.execPath, ['scripts/export-research-data.mjs'], {
    cwd: tmp, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, REUSE_FROZEN_RESEARCH_OUTPUTS: '1' },
  });
  const differing = [];
  for (const rel of tracked) {
    const generatedPath = path.join(tmp, rel);
    if (!fs.existsSync(generatedPath)) { differing.push({ file: rel, issue: 'missing after export' }); continue; }
    if (committed.get(rel) !== sha(fs.readFileSync(generatedPath))) differing.push({ file: rel, issue: 'committed export differs from regenerated export' });
  }
  for (const dir of dirs) {
    for (const file of fs.readdirSync(path.join(tmp, dir), { recursive: true, withFileTypes: true })) {
      if (file.isDirectory()) continue;
      const rel = path.relative(tmp, path.join(file.parentPath, file.name)).split(path.sep).join('/');
      if (!committed.has(rel) && !gitignored(rel)) differing.push({ file: rel, issue: 'new file produced by export but not committed' });
    }
  }
  if (release && !differing.length) {
    const rel = `public/research-data/${PROVENANCE_FILE}`;
    if (committed.has(rel) || !gitignored(rel)) throw new Error('Deployment identity must stay outside the committed mirrors.');
    fs.copyFileSync(path.join(tmp, rel), path.join(root, rel));
  }
  console.log(JSON.stringify({ status: differing.length ? 'fail' : 'pass', checked: tracked.length, differing }, null, 1));
  if (differing.length) process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
