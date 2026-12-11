// CI check: every command builds valid JSON for Discord, names are unique, limits are kept.
import { ALL, byName, COMPONENTS } from '../src/bot/commands/index.js';

const problems = [];
byName();
let total = 0;
for (const c of ALL) {
  let j;
  try { j = c.data.toJSON(); } catch (e) { problems.push(`/${c.data.name}: ${e.message}`); continue; }
  if (typeof c.execute !== 'function') problems.push(`/${j.name}: no execute()`);
  const walk = (opts = [], where) => {
    if (opts.length > 25) problems.push(`${where}: more than 25 options`);
    for (const o of opts) {
      if (!/^[-_\p{L}\p{N}]{1,32}$/u.test(o.name) || o.name !== o.name.toLowerCase()) problems.push(`${where} ${o.name}: bad option name`);
      if (!o.description || o.description.length > 100) problems.push(`${where} ${o.name}: description must be 1-100 characters`);
      if (o.choices?.length > 25) problems.push(`${where} ${o.name}: more than 25 choices`);
      if (o.autocomplete && typeof c.autocomplete !== 'function') problems.push(`${where} ${o.name}: autocomplete without a handler`);
      walk(o.options, `${where} ${o.name}`);
    }
  };
  walk(j.options, '/' + j.name);
  total += JSON.stringify(j).length;
}
if (ALL.length > 100) problems.push('More than 100 commands.');
for (const [k, v] of Object.entries(COMPONENTS)) if (typeof v !== 'function') problems.push(`component ${k} is not a function`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`${ALL.length} commands OK (${total} bytes), ${Object.keys(COMPONENTS).length} component handlers: ${Object.keys(COMPONENTS).join(', ')}`);
