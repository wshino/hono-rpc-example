#!/usr/bin/env bun
import fs from 'node:fs';
import path from 'node:path';
import { createChecker } from './lib/check.mjs';

const root = process.cwd();
const { walkTs, rel, report } = createChecker(root);
const problems = [];

const srcFiles = walkTs(path.join(root, 'src'));
const schemaOwners = [];

for (const file of srcFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/jsonrpc:\s*z\.literal\(['"]2\.0['"]\)/.test(line)) {
      schemaOwners.push(`${rel(file)}:${i + 1}`);
      if (rel(file) !== 'src/rpcRouter.ts') {
        problems.push(
          `${rel(file)}:${i + 1}: jsonRpcRequestSchema is defined outside src/rpcRouter.ts; keep the request schema and its z.infer type in one owner`
        );
      }
    }
    if (/\binterface\s+JsonRpcRequest\b/.test(line)) {
      problems.push(
        `${rel(file)}:${i + 1}: JsonRpcRequest is hand-written; derive it from jsonRpcRequestSchema with z.infer in src/rpcRouter.ts`
      );
    }
    if (/\bas\s+JsonRpcRequest\b/.test(line)) {
      problems.push(
        `${rel(file)}:${i + 1}: cast to JsonRpcRequest hides drift from jsonRpcRequestSchema; use the z.infer type from src/rpcRouter.ts`
      );
    }
    if (/^\s*[^=]*\b[\w.]+\.parse\([^)]*\)\s*;\s*$/.test(line)) {
      problems.push(
        `${rel(file)}:${i + 1}: Zod parse result is discarded; keep it (const parsed = ...) and pass parsed.data to the handler`
      );
    }
  });
}

if (schemaOwners.length === 0) {
  problems.push('src/rpcRouter.ts: jsonRpcRequestSchema not found; define it in src/rpcRouter.ts');
}

report(
  problems,
  'JSON-RPC contract violation(s)',
  `PASS: JSON-RPC request has one schema owner (${schemaOwners.join(', ')}) and parsed params reach the handler`
);
