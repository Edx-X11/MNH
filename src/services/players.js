// Player numbers: VRChat on Steam (Steam's official Web API, the same number SteamDB charts)
// and everyone online in VRChat (from VRChat). MNH samples both every 5 minutes and keeps its own
// history for peaks and charts. (SteamDB itself asks people not to scrape it, so the Discord
// embeds link to its chart instead.)
export const STEAM_APP = 438100;
export const STEAMDB_CHART = `https://steamdb.info/app/${STEAM_APP}/charts/`;

export async function steamPlayers(fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${STEAM_APP}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Steam answered ${res.status}`);
  const j = await res.json();
  if (j?.response?.result !== 1) throw new Error('Steam gave no player count');
  return Number(j.response.player_count);
}

export class PlayerHistory {
  constructor(store) { this.store = store; }

  record(ts, steam, online) {
    this.store.q('INSERT OR REPLACE INTO player_counts (ts, steam, vrchat_online) VALUES (?, ?, ?)').run(ts, steam ?? null, online ?? null);
    // keep 90 days at full detail
    this.store.q('DELETE FROM player_counts WHERE ts < ?').run(ts - 90 * 86400000);
  }

  latest() { return this.store.q('SELECT * FROM player_counts ORDER BY ts DESC LIMIT 1').get() || null; }

  since(ms, now = Date.now()) { return this.store.q('SELECT ts, steam, vrchat_online FROM player_counts WHERE ts >= ? ORDER BY ts').all(now - ms); }

  /** Peaks over 24 h, 7 days and everything kept. */
  peaks(now = Date.now()) {
    const p = (ms, col) => this.store.q(`SELECT ${col} AS v, ts FROM player_counts WHERE ts >= ? AND ${col} IS NOT NULL ORDER BY ${col} DESC LIMIT 1`).get(now - ms) || null;
    const all = (col) => this.store.q(`SELECT ${col} AS v, ts FROM player_counts WHERE ${col} IS NOT NULL ORDER BY ${col} DESC LIMIT 1`).get() || null;
    return {
      steam: { day: p(86400000, 'steam'), week: p(7 * 86400000, 'steam'), all: all('steam') },
      online: { day: p(86400000, 'vrchat_online'), week: p(7 * 86400000, 'vrchat_online'), all: all('vrchat_online') },
    };
  }

  /** Averages into `buckets` equal slices (for charts), skipping empty ones. */
  series(ms, buckets, col, now = Date.now()) {
    const rows = this.since(ms, now).filter((r) => r[col] != null);
    const size = ms / buckets;
    const out = Array.from({ length: buckets }, () => []);
    for (const r of rows) { const i = Math.min(buckets - 1, Math.floor((r.ts - (now - ms)) / size)); if (i >= 0) out[i].push(r[col]); }
    return out.map((b) => (b.length ? Math.round(b.reduce((a, c) => a + c, 0) / b.length) : null));
  }
}

/** ▁▂▃▅▇ sparkline for Discord; gaps show as spaces. */
export function sparkline(values) {
  const nums = values.filter((v) => v != null);
  if (!nums.length) return '';
  const min = Math.min(...nums), max = Math.max(...nums);
  const bars = '▁▂▃▄▅▆▇█';
  return values.map((v) => (v == null ? ' ' : bars[max === min ? 3 : Math.round(((v - min) / (max - min)) * 7)])).join('');
}

export const fmt = (n) => (n == null ? '–' : Number(n).toLocaleString('en-GB'));
