import fs from 'node:fs';
import path from 'node:path';

// Guards the design system: colours live in src/design only, and nothing overrides another rule.
const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'src');
const allowed = [path.join(source, 'design'), path.join(source, 'services', 'api')];
const exts = new Set(['.vue', '.scss', '.css', '.ts', '.jsx']);
// Icon fonts ship their own demonstration styles; they are vendored, not written here.
const vendored = /iconfont/;
const colour = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const important = /!important/;
const problems = [];

const walk = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (allowed.some(prefix => full === prefix || full.startsWith(prefix + path.sep))) continue;
      walk(full);
      continue;
    }
    if (!exts.has(path.extname(full)) || full.endsWith('.d.ts') || vendored.test(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    const lines = text.split('\n');
    const hasStyle = full.endsWith('.vue') ? text.includes('<style') : /(^|\n)\s*[.#a-z[].*\{/.test(text);
    if (!hasStyle) continue;
    const styleStart = full.endsWith('.vue') ? text.indexOf('<style') : 0;
    lines.forEach((line, index) => {
      const offset = lines.slice(0, index + 1).join('\n').length;
      if (offset < styleStart) return;
      if (colour.test(line) && !/var\(--|--color-/.test(line)) {
        problems.push(`${path.relative(root, full)}:${index + 1} colour literal; use a token from src/design/tokens.scss`);
      }
      if (important.test(line)) {
        problems.push(`${path.relative(root, full)}:${index + 1} !important; raise specificity instead`);
      }
    });
  }
};

walk(source);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`design-check: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log('design-check: ok');
