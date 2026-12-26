#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const scriptsDir = path.join(process.cwd(), 'scripts');
const checks = fs
  .readdirSync(scriptsDir)
  .filter((file) => /^check-.*\.mjs$/.test(file))
  .sort();

if (checks.length === 0) {
  console.error('FAIL: no scripts/check-*.mjs found');
  process.exit(1);
}

for (const check of checks) {
  const result = spawnSync('bun', [path.join('scripts', check)], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`PASS: ${checks.length} check scripts passed (${checks.join(', ')})`);
