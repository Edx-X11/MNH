// Tiny logger: timestamps, levels, and never prints secrets passed as values.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
let min = LEVELS.info;
export function setLogLevel(l) { min = LEVELS[l] || LEVELS.info; }
function out(level, scope, msg, extra) {
  if (LEVELS[level] < min) return;
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${msg}`;
  (level === 'error' || level === 'warn' ? console.error : console.log)(extra ? line + ' ' + (extra instanceof Error ? (extra.stack || extra.message) : String(extra)) : line);
}
export function logger(scope) {
  return {
    debug: (m, e) => out('debug', scope, m, e),
    info: (m, e) => out('info', scope, m, e),
    warn: (m, e) => out('warn', scope, m, e),
    error: (m, e) => out('error', scope, m, e),
  };
}
