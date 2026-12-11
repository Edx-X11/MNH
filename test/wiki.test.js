import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir = new URL('../wiki/', import.meta.url).pathname;
const pages = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
const names = new Set(pages.map((f) => f.replace(/\.md$/, '')));

test('every wiki link points at a page that exists', () => {
  const missing = [];
  for (const f of pages) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    for (const m of text.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
      const target = (m[2] || m[1]).split('#')[0].trim().replace(/ /g, '-');
      if (!names.has(target)) missing.push(`${f}: [[${m[0].slice(2, -2)}]]`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every page is in the sidebar', () => {
  const sidebar = fs.readFileSync(path.join(dir, '_Sidebar.md'), 'utf8');
  const left = [...names].filter((n) => !n.startsWith('_') && !sidebar.includes(`[[${n}]]`) && !sidebar.includes(`|${n}]]`));
  assert.deepEqual(left, []);
});

test('every setting in .env.example is documented', () => {
  const env = fs.readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const conf = fs.readFileSync(path.join(dir, 'Configuration.md'), 'utf8');
  const keys = [...env.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
  assert.ok(keys.length > 10);
  assert.deepEqual(keys.filter((k) => !conf.includes('`' + k + '`')), []);
});

test('every setting the code reads is in .env.example', () => {
  const env = fs.readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const code = fs.readFileSync(new URL('../src/config.js', import.meta.url), 'utf8');
  const used = [...code.matchAll(/env\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(used)].filter((k) => !env.includes(k + '=')), []);
});
