// Message templates for welcome, goodbye and level-up messages.
// {user} mention · {username} name · {displayname} · {server} server name · {count} member count
// · {countth} "42nd" · {level} level · {xp} total XP
export const TEMPLATE_KEYS = ['user', 'username', 'displayname', 'server', 'count', 'countth', 'level', 'xp'];

/** Fills {placeholders}. Unknown ones stay as they are; @everyone/@here are made harmless. */
export function fillTemplate(text, vars) {
  const out = String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k.toLowerCase() in vars && vars[k.toLowerCase()] !== undefined ? String(vars[k.toLowerCase()]) : m));
  return out.replace(/@(everyone|here)/g, '@​$1').slice(0, 2000);
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
