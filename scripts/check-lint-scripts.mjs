#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { createChecker } from './lib/check.mjs';

const root = process.cwd();
const { report } = createChecker(root);
const problems = [];

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lint = pkg.scripts?.lint ?? '';
if (!/\bscripts\/lint\.mjs\b/.test(lint)) {
  problems.push(
    `package.json: scripts.lint enumerates check scripts by hand ("${lint}"); use "bun scripts/lint.mjs" so every scripts/check-*.mjs runs automatically`
  );
}

const scriptsDir = path.join(root, 'scripts');
const checkFiles = fs
  .readdirSync(scriptsDir)
  .filter((file) => /^check-.*\.mjs$/.test(file))
  .sort();

for (const file of checkFiles) {
  const full = path.join(scriptsDir, file);
  const lines = fs.readFileSync(full, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (
      /^\s*(?:export\s+)?function\s+(?:walk|walkTs|rel)\s*\(/.test(line) ||
      /^\s*(?:export\s+)?const\s+(?:walk|walkTs|rel)\s*=/.test(line)
    ) {
      problems.push(
        `scripts/${file}:${i + 1}: local walk/rel helper; use createChecker(root) from scripts/lib/check.mjs instead`
      );
    }
  });
}

report(
  problems,
  'lint script violation(s)',
  `PASS: lint runs all ${checkFiles.length} check scripts and none redefine shared helpers`
);
