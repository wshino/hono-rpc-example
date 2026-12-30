#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { createChecker } from './lib/check.mjs';

const root = process.cwd();
const { walkTs, rel, report } = createChecker(root);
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
        `${rel(file)}:${i + 1}: console.${m[1]} is banned in src/**/*.ts (no-console allows error/warn/info); use console.error, console.warn, or console.info`
      );
    }
  });
}

for (const file of tsFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const comment = line.match(/(?:^|\s)\/\/\s*(.*)$/);
    if (comment && !comment[1].startsWith('why:')) {
      problems.push(
        `${rel(file)}:${i + 1}: comment restates code; delete it, or if it explains a non-obvious why, write \`// why: <reason>\``
      );
    }
    if (
      /:\s*any\b/.test(line) ||
      /\bas\s+any\b/.test(line) ||
      /<any>/.test(line) ||
      /\bany\[\]/.test(line)
    ) {
      problems.push(`${rel(file)}:${i + 1}: explicit any — use the real type (unknown at boundaries and narrow it)`);
    }
    if (/@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable/.test(line)) {
      const hasMeta =
        /reason=\S+/.test(line) && /expires=\d{4}-\d{2}-\d{2}/.test(line) && /approved-by=\S+/.test(line);
      if (!hasMeta) {
        problems.push(
          `${rel(file)}:${i + 1}: bare type/lint suppression — fix the cause, or add reason=<why> expires=YYYY-MM-DD approved-by=<who>`
        );
      } else {
        const date = line.match(/expires=(\d{4}-\d{2}-\d{2})/)[1];
        if (date < new Date().toISOString().slice(0, 10)) {
          problems.push(`${rel(file)}:${i + 1}: suppression expired on ${date} — fix the cause and remove it`);
        }
      }
    }
  });
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const scripts = pkg.scripts ?? {};
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

const cursorSettingsPath = path.join(root, '.cursorsettings');
if (fs.existsSync(cursorSettingsPath)) {
  const settings = JSON.parse(fs.readFileSync(cursorSettingsPath, 'utf8'));
  if (settings['editor.defaultFormatter'] === 'esbenp.prettier-vscode' && !('prettier' in deps)) {
    problems.push(
      `${rel(cursorSettingsPath)}: defaultFormatter esbenp.prettier-vscode needs prettier in devDependencies; add prettier with a format check or remove the setting`
    );
  }
  if (settings['typescript.preferences.importModuleSpecifier'] === 'non-relative') {
    for (const file of tsFiles) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (/\bfrom\s+['"]\.\.?\//.test(line) || /\bimport\(\s*['"]\.\.?\//.test(line)) {
          problems.push(
            `${rel(file)}:${i + 1}: relative import contradicts .cursorsettings importModuleSpecifier=non-relative; use the configured setting or remove it`
          );
        }
      });
    }
  }
}

const prettierrcPath = path.join(root, '.prettierrc');
if (fs.existsSync(prettierrcPath) && !('prettier' in deps)) {
  problems.push(
    `${rel(prettierrcPath)}: prettier config exists but prettier is not in devDependencies; add prettier with a format check or delete .prettierrc`
  );
}

const cursorRulesPath = path.join(root, '.cursorrules');
if (fs.existsSync(cursorRulesPath)) {
  const rules = JSON.parse(fs.readFileSync(cursorRulesPath, 'utf8'));
  const prefs = rules.ai_settings?.code_generation?.preferences ?? {};
  const versioning = rules.ai_settings?.dependencies?.versioning ?? {};
  if (versioning.strategy === 'fixed') {
    for (const [name, version] of Object.entries(deps)) {
      if (/^[\^~]/.test(version)) {
        problems.push(
          `package.json: ${name} uses "${version}" but .cursorrules declares versioning.strategy=fixed; pin the exact version or remove the claim`
        );
      }
    }
  }
  if (prefs.style?.error_handling === 'typed-errors') {
    const hasErrorClass = srcFiles.some((file) =>
      /class\s+\w*Error\s+extends\s+Error\b/.test(fs.readFileSync(file, 'utf8'))
    );
    if (!hasErrorClass) {
      problems.push(
        `${rel(cursorRulesPath)}: error_handling=typed-errors is not enforced (no class *Error extends Error in src); add typed errors or remove the claim`
      );
    }
  }
}
const readmePath = path.join(root, 'README.md');
const readmeRel = path.relative(root, readmePath).split(path.sep).join('/');
if (fs.existsSync(readmePath)) {
  const lines = fs.readFileSync(readmePath, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/\bexport\s+const\s+(?:schema|handler)\b/.test(line)) {
      problems.push(
        `${readmeRel}:${i + 1}: handler implementation is copied into README; link to src/handlers/<method>.ts instead`
      );
    }
    if (/\bbun test\b/.test(line)) {
      const watch = /\bbun test --watch\b/.test(line);
      const replacement = watch && scripts['test:watch'] ? 'bun run test:watch' : 'bun run test';
      const script = watch && scripts['test:watch'] ? `test:watch (${scripts['test:watch']})` : `test (${scripts.test})`;
      problems.push(
        `${rel(readmePath)}:${i + 1}: \`bun test\` runs Bun's built-in runner and bypasses package.json script ${script}; use \`${replacement}\``
      );
    }
    for (const m of line.matchAll(/\bbun run ([^\s`]+)/g)) {
      const target = m[1];
      if (target.startsWith('-') || target.includes('/') || target.includes('.')) continue;
      if (!(target in scripts)) {
        problems.push(`${rel(readmePath)}:${i + 1}: \`bun run ${target}\` has no matching script in package.json`);
      }
    }
  });
}

report(
  problems,
  'rule violation(s)',
  `PASS: ${srcFiles.length + testFiles.length} TS files and README commands match the repo rules`
);
