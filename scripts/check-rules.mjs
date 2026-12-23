#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { walkTs, rel, report } from './lib/check.mjs';

const root = process.cwd();
const problems = [];

const srcFiles = walkTs(path.join(root, 'src'));
const testFiles = walkTs(path.join(root, 'test'));
const tsFiles = [...srcFiles, ...testFiles];

const consoleAllow = new Set(['error', 'warn', 'info']);
for (const file of srcFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const m = line.match(/\bconsole\.(\w+)\s*\(/);
    if (m && !consoleAllow.has(m[1])) {
      problems.push(
        `${rel(root, file)}:${i + 1}: console.${m[1]} is banned in src/**/*.ts (no-console allows error/warn/info); use console.error, console.warn, or console.info`
      );
    }
  });
}

for (const file of tsFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (
      /:\s*any\b/.test(line) ||
      /\bas\s+any\b/.test(line) ||
      /<any>/.test(line) ||
      /\bany\[\]/.test(line)
    ) {
      problems.push(`${rel(root, file)}:${i + 1}: explicit any — use the real type (unknown at boundaries and narrow it)`);
    }
    if (/@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable/.test(line)) {
      const hasMeta =
        /reason=\S+/.test(line) && /expires=\d{4}-\d{2}-\d{2}/.test(line) && /approved-by=\S+/.test(line);
      if (!hasMeta) {
        problems.push(
          `${rel(root, file)}:${i + 1}: bare type/lint suppression — fix the cause, or add reason=<why> expires=YYYY-MM-DD approved-by=<who>`
        );
      } else {
        const date = line.match(/expires=(\d{4}-\d{2}-\d{2})/)[1];
        if (date < new Date().toISOString().slice(0, 10)) {
          problems.push(`${rel(root, file)}:${i + 1}: suppression expired on ${date} — fix the cause and remove it`);
        }
      }
    }
  });
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const scripts = pkg.scripts ?? {};
const readmePath = path.join(root, 'README.md');
if (fs.existsSync(readmePath)) {
  const lines = fs.readFileSync(readmePath, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/\bbun test\b/.test(line)) {
      const watch = /\bbun test --watch\b/.test(line);
      const replacement = watch && scripts['test:watch'] ? 'bun run test:watch' : 'bun run test';
      const script = watch && scripts['test:watch'] ? `test:watch (${scripts['test:watch']})` : `test (${scripts.test})`;
      problems.push(
        `${rel(root, readmePath)}:${i + 1}: \`bun test\` runs Bun's built-in runner and bypasses package.json script ${script}; use \`${replacement}\``
      );
    }
    for (const m of line.matchAll(/\bbun run ([^\s`]+)/g)) {
      const target = m[1];
      if (target.startsWith('-') || target.includes('/') || target.includes('.')) continue;
      if (!(target in scripts)) {
        problems.push(`${rel(root, readmePath)}:${i + 1}: \`bun run ${target}\` has no matching script in package.json`);
      }
    }
  });
}

report(
  problems,
  'rule violation(s)',
  `PASS: ${srcFiles.length + testFiles.length} TS files and README commands match the repo rules`
);
