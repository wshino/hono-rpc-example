import fs from 'node:fs';
import path from 'node:path';

export function createChecker(root) {
  const rel = (file) => path.relative(root, file).split(path.sep).join('/');

  function walkTs(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkTs(full, out);
      else if (entry.name.endsWith('.ts')) out.push(full);
    }
    return out;
  }

  function report(problems, label, passMessage) {
    if (problems.length > 0) {
      for (const problem of problems) console.error(problem);
      console.error(`FAIL: ${problems.length} ${label}. Fix the items above.`);
      process.exit(1);
    }
    console.log(passMessage);
  }

  return { walkTs, rel, report };
}
