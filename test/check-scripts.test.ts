import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scripts = {
  rules: path.join(repoRoot, 'scripts', 'check-rules.mjs'),
  contract: path.join(repoRoot, 'scripts', 'check-jsonrpc-contract.mjs'),
  lintScripts: path.join(repoRoot, 'scripts', 'check-lint-scripts.mjs'),
};

const packageJson = JSON.stringify({
  scripts: {
    lint: 'bun scripts/lint.mjs',
    test: 'bun run lint && vitest run',
    'test:watch': 'vitest',
  },
  dependencies: {},
  devDependencies: {},
});

const baseFiles: Record<string, string> = {
  'package.json': packageJson,
  'README.md': '# Fixture\n',
  'src/foo.ts': 'export const value = 1;\n',
};

const dirs: string[] = [];

afterEach(() => {
  while (dirs.length > 0) {
    fs.rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

function fixture(overrides: Record<string, string> = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hono-check-'));
  dirs.push(dir);
  for (const [name, content] of Object.entries({ ...baseFiles, ...overrides })) {
    if (content === '') continue;
    const full = path.join(dir, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}

function run(script: string, cwd: string) {
  const result = spawnSync('bun', [script], { cwd, encoding: 'utf8' });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

describe('check-rules', () => {
  it('passes a clean fixture', () => {
    const result = run(scripts.rules, fixture());
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('PASS:');
  });

  it('reports a comment that restates code', () => {
    const dir = fixture({ 'src/foo.ts': '// restates the code\nexport const value = 1;\n' });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/foo.ts:1: comment restates code');
  });

  it('reports a prettier defaultFormatter without prettier', () => {
    const dir = fixture({
      '.cursorsettings': JSON.stringify({ 'editor.defaultFormatter': 'esbenp.prettier-vscode' }),
    });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('.cursorsettings: defaultFormatter');
  });

  it('reports a relative import against non-relative setting', () => {
    const dir = fixture({
      '.cursorsettings': JSON.stringify({
        'typescript.preferences.importModuleSpecifier': 'non-relative',
      }),
      'src/foo.ts': "import { x } from './x';\n",
    });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/foo.ts:1: relative import contradicts');
  });

  it('reports a prettier config without prettier', () => {
    const dir = fixture({ '.prettierrc': '{}\n' });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('.prettierrc: prettier config exists');
  });

  it('reports typed-errors without an error class', () => {
    const dir = fixture({
      '.cursorrules': JSON.stringify({
        ai_settings: {
          code_generation: {
            preferences: {
              style: { error_handling: 'typed-errors' },
            },
          },
        },
      }),
    });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('.cursorrules: error_handling=typed-errors');
  });

  it('reports README bun test', () => {
    const dir = fixture({ 'README.md': 'bun test\n' });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('README.md:1: `bun test`');
  });

  it('reports console.log in src', () => {
    const dir = fixture({ 'src/foo.ts': 'console.log(1);\n' });
    const result = run(scripts.rules, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/foo.ts:1: console.log is banned');
  });
});

describe('check-jsonrpc-contract', () => {
  it('passes a fixture with the schema owner', () => {
    const dir = fixture({
      'src/rpcRouter.ts': "export const jsonRpcRequestSchema = z.object({ jsonrpc: z.literal('2.0') });\n",
    });
    const result = run(scripts.contract, dir);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('PASS:');
  });

  it('reports a missing schema owner', () => {
    const result = run(scripts.contract, fixture());
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('jsonRpcRequestSchema not found');
  });

  it('reports a schema defined outside rpcRouter.ts', () => {
    const dir = fixture({
      'src/foo.ts': "export const jsonRpcRequestSchema = z.object({ jsonrpc: z.literal('2.0') });\n",
    });
    const result = run(scripts.contract, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('defined outside src/rpcRouter.ts');
  });

  it('reports a discarded parse result', () => {
    const dir = fixture({
      'src/rpcRouter.ts': "export const jsonRpcRequestSchema = z.object({ jsonrpc: z.literal('2.0') });\n",
      'src/foo.ts': 'schema.parse(body);\n',
    });
    const result = run(scripts.contract, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Zod parse result is discarded');
  });
});

describe('check-lint-scripts', () => {
  it('reports a hand-wired lint script', () => {
    const dir = fixture({
      'package.json': JSON.stringify({
        scripts: { lint: 'bun scripts/check-sample.mjs && bun scripts/check-rules.mjs' },
        dependencies: {},
        devDependencies: {},
      }),
      'scripts/check-sample.mjs': '#!/usr/bin/env bun\n',
    });
    const result = run(scripts.lintScripts, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('enumerates check scripts by hand');
  });

  it('reports a local walk helper in a check script', () => {
    const dir = fixture({
      'scripts/check-sample.mjs': 'function walk() {}\n',
    });
    const result = run(scripts.lintScripts, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('scripts/check-sample.mjs:1: local walk/rel helper');
  });

  it('passes a discovered lint script with shared helpers', () => {
    const dir = fixture({
      'scripts/check-sample.mjs': "import { createChecker } from './lib/check.mjs';\n",
    });
    const result = run(scripts.lintScripts, dir);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('PASS:');
  });
});
