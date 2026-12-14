// Every slash command, in one list. Each module exports `commands`: [{ data, execute, autocomplete?, buttons? }].
import * as about from './about.js';
import * as levels from './levels.js';
import * as vrchat from './vrchat.js';
import * as setup from './setup.js';
import * as roles from './roles.js';
import * as music from './music.js';
import * as moderation from './moderation.js';
import * as utility from './utility.js';
import * as community from './community.js';

export const ALL = [about, levels, vrchat, setup, roles, music, moderation, utility, community].flatMap((m) => m.commands);

/** Button / select-menu handlers by custom id prefix ("vrc:verify" → module handler). */
export const COMPONENTS = Object.assign({}, ...[about, levels, vrchat, setup, roles, music, moderation, utility, community].map((m) => m.components || {}));

export function byName() {
  const map = new Map();
  for (const c of ALL) {
    const n = c.data.name;
    if (map.has(n)) throw new Error('Two commands are called /' + n);
    map.set(n, c);
  }
  return map;
}
