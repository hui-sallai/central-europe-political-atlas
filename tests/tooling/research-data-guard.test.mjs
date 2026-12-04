// Tests for the research-data write guard (.claude/hooks). Run: pnpm tooling:test
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { classifyCommand, createContext, sourceWriteFindings } from "../../.claude/hooks/lib/research-data-guard.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const classify = (command, cwd = root) => classifyCommand(command, createContext(root, cwd));
const asks = (command, cwd) => classify(command, cwd).length > 0;

test("shell mutation syntax on protected paths asks", () => {
  for (const command of [
    "echo x > src/data/release.json",
    "echo x >> ./public/research-data/manifest.json",
    `echo x > ${root}/src/data/serbia/x.json`,
    "cat foo | tee src/data/observations/observations.json",
    "cp /tmp/a.json src/data/historical/annual_descriptive_history.json",
    "cp -r scratch/data/ src/data",
    "mv src/data/serbia/raw/a.json /tmp/",
    "rm -rf public/research-data/v2",
    "rm src/data/**/*.json",
    "sed -i '' 's/a/b/' src/data/sources/sources.json",
    "perl -pi -e 's/a/b/' public/research-data/x.csv",
    "find src/data -name '*.tmp' -delete",
    "find public/research-data -type f -exec rm {} +",
    "touch src/data/new.json",
    "unzip pkg.zip -d public/research-data",
    "curl -s https://example.org -o src/data/raw.json",
    "tar -xzf bundle.tgz -C src/data",
    "ln -s /tmp/x src/data/x",
    "rsync -a staged/ src/data/",
    "cd src/data && rm serbia/raw/x.json",
    "cd src/data/historical; echo > a.json",
    "node -e \"require('fs').writeFileSync('src/data/x.json', '{}')\"",
    "python3 -c \"open('src/data/x.json','w').write('{}')\"",
    "node <<'EOF'\nconst fs = require('fs');\nfs.writeFileSync('public/research-data/a.json', '1');\nEOF",
    "bash -c 'echo 1 > src/data/x'",
    "cat > src/data/x.json <<'EOF'\n{}\nEOF",
    "git checkout -- public/research-data",
    "git restore src/data/analysis/advanced_analysis_validation_summary.json",
    "git rm src/data/observations/observations.json",
  ]) assert.ok(asks(command), `expected ask: ${command}`);
});

test("known writers and acquisition/build commands ask", () => {
  for (const command of [
    "pnpm hf:acquire", "pnpm run historical-annual:acquire", "npm run historical-monthly:acquire", "pnpm historical-regional:acquire",
    "node scripts/serbia-sors/ingest.mjs", "node scripts/serbia-sors/ingest.mjs --offline", "pnpm macro:acquire-drivers",
    ".venv/bin/python scripts/acquisition/acquire-macro-drivers.py", "pnpm export:research-data", "pnpm package:research-data",
    "pnpm build", "pnpm data-coverage:audit", "pnpm lp:build", "pnpm panel-lp:reference", "pnpm var:selection-bootstrap-simulate",
    "node scripts/data-refresh/apply.mjs --run x", "REUSE_FROZEN_RESEARCH_OUTPUTS=1 pnpm export:research-data",
    "node scripts/export-research-data.mjs && node scripts/release/build-research-package.mjs",
    "pnpm lp:path-validate", "node scripts/validation/validate-local-projections.mjs",
  ]) assert.ok(asks(command), `expected ask: ${command}`);
});

test("read-only commands and validators stay silent", () => {
  for (const command of [
    "cat src/data/release.json", "head -5 src/data/serbia/serbia_indicator_mapping.json", "ls public/research-data",
    "grep -rn gdp src/data/observations", "jq '.records | length' src/data/historical/annual_descriptive_history.json",
    "cp src/data/release.json /tmp/release.json", "shasum -a 256 src/data/high-frequency/*.json",
    "find src/data -name '*.json' -exec shasum {} +", "git diff -- src/data", "git status --short src/data",
    "git log --oneline -- public/research-data", "git show HEAD:src/data/release.json > /tmp/r.json",
    "wc -l src/data/serbia/*.json 2>/dev/null", "node -e \"console.log(require('./src/data/release.json').version)\"",
    "pnpm data-coverage:validate", "pnpm ui-language:qa", "pnpm lint", "pnpm typecheck", "pnpm build:site", "pnpm test:ui",
    "pnpm historical-annual:validate", "pnpm historical-monthly:validate", "pnpm historical-regional:validate",
    "pnpm serbia-audit:validate", "pnpm release:validate", "pnpm seo:validate", "pnpm news:validate", "pnpm lp:validate",
    "pnpm ui:regression-validate", "pnpm panel-lp:validate", "pnpm var:selection-bootstrap-reference-validate",
    "node scripts/data-refresh/plan.mjs --mode monthly --offline", "pnpm data-refresh:plan -- --mode serbia",
    "echo done > /tmp/x.txt", "rm -rf .tmp-data-refresh/run-1", "cp -r src/data .tmp-data-refresh/run-1/src/",
  ]) assert.deepEqual(classify(command), [], `expected silent: ${command}`);
});

test("git tree operations ask only when research data would change", () => {
  assert.ok(asks("git checkout 2e4f08c"), "older commit has different research data");
  assert.deepEqual(classify("git checkout HEAD"), []);
  assert.deepEqual(classify("git checkout -- src/app/page.tsx"), []);
  assert.ok(asks("git pull"));
});

test("static write analysis follows path variables and helpers", () => {
  assert.deepEqual(sourceWriteFindings(`const out = path.join(root, "public/og");\nfs.writeFileSync(path.join(out, "a.png"), b);\nconst r = read("src/data/release.json");`), []);
  assert.deepEqual(sourceWriteFindings(`const data = path.join(root, "src/data"); const dir = path.join(data, "lp");\nconst write = (n, v) => fs.writeFileSync(path.join(dir, n), v);\nwrite("a.json", 1);`), [3]);
  assert.deepEqual(sourceWriteFindings(`OUT = ROOT / "src" / "data" / "macro"\n(OUT / "x.json").write_text("1")`, { python: true }), [2]);
  assert.deepEqual(sourceWriteFindings(`const s = "a".replace("x", "y");\nconsole.log("src/data")`), []);
  assert.deepEqual(sourceWriteFindings(`export const P = "src/data/x.json";\nif (import.meta.url === \`file://\${process.argv[1]}\`) {\n  fs.writeFileSync(P, "1");\n}`, { importedOnly: true }), []);
});

test("configured PreToolUse hook asks about protected writes and skips routine reads", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(root, ".claude/settings.json"), "utf8"));
  const guard = hooks.PreToolUse.find(({ hooks }) => hooks.some(({ command }) => command.includes("guard-research-data.mjs")));
  for (const tool of ["Bash", "Edit", "Write", "MultiEdit", "NotebookEdit"]) assert.match(tool, new RegExp(guard.matcher));
  const run = (tool_name, tool_input, cwd = root) => {
    const result = spawnSync(process.execPath, [path.join(root, ".claude/hooks/guard-research-data.mjs")], {
      input: JSON.stringify({ tool_name, tool_input, cwd }), encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : "";
  };
  assert.equal(run("Bash", { command: "rm src/data/release.json" }), "ask");
  assert.equal(run("Bash", { command: "pnpm lint" }), "");
  assert.equal(run("Write", { file_path: path.join(root, "src/data/x.json") }), "ask");
  assert.equal(run("Edit", { file_path: "research-data/x.json" }, path.join(root, "public")), "ask");
  assert.equal(run("Edit", { file_path: path.join(root, "src/app/page.tsx") }), "");
});
