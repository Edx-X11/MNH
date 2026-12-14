// All of MNH's data lives in one SQLite file (data/mnh.db), using Node's built-in SQLite.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_SETTINGS = Object.freeze({
  welcome: { enabled: false, channelId: null, message: 'Welcome to **{server}**, {user}! You are member #{count}.', dm: false, dmMessage: '' },
  goodbye: { enabled: false, channelId: null, message: '**{username}** has left {server}.' },
  logs: { channelId: null },
  levels: {
    enabled: true, channelId: null, message: 'GG {user}, you reached **level {level}**!',
    xpMin: 15, xpMax: 25, cooldownSec: 60, voiceXpPerMinute: 5, ignoredChannels: [], stackRewards: true,
  },
  vrchat: { verifiedRoleId: null, statusChannelId: null, groupId: null, groupName: null, instancesChannelId: null },
  music: { youtube: null, djRoleId: null },
  birthdays: { enabled: false, channelId: null, roleId: null, timezone: 'Europe/London', message: '🎂 Happy birthday {user}! Have the best day!' },
  tickets: { categoryId: null, staffRoleId: null },
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS guild_settings (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS levels (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, messages INTEGER NOT NULL DEFAULT 0,
  voice_minutes INTEGER NOT NULL DEFAULT 0, last_xp_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (guild_id, user_id));
CREATE INDEX IF NOT EXISTS levels_rank ON levels (guild_id, xp DESC);
CREATE TABLE IF NOT EXISTS level_rewards (guild_id TEXT NOT NULL, level INTEGER NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY (guild_id, level, role_id));
CREATE TABLE IF NOT EXISTS auto_roles (guild_id TEXT NOT NULL, role_id TEXT NOT NULL, target TEXT NOT NULL DEFAULT 'humans', PRIMARY KEY (guild_id, role_id, target));
CREATE TABLE IF NOT EXISTS reaction_roles (
  guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, message_id TEXT NOT NULL, emoji TEXT NOT NULL, role_id TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'toggle', PRIMARY KEY (message_id, emoji));
CREATE TABLE IF NOT EXISTS vrchat_links (
  user_id TEXT PRIMARY KEY, vrc_user_id TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, verified_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vrchat_pending (user_id TEXT PRIMARY KEY, vrc_user_id TEXT NOT NULL, display_name TEXT NOT NULL, code TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS warnings (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, mod_id TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, guild_id TEXT, channel_id TEXT, text TEXT NOT NULL, due_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS player_counts (ts INTEGER PRIMARY KEY, steam INTEGER, vrchat_online INTEGER);
CREATE TABLE IF NOT EXISTS birthdays (user_id TEXT PRIMARY KEY, month INTEGER NOT NULL, day INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS birthday_given (guild_id TEXT NOT NULL, user_id TEXT NOT NULL, date TEXT NOT NULL, PRIMARY KEY (guild_id, user_id));
CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, channel_id TEXT NOT NULL UNIQUE, opened_at INTEGER NOT NULL, closed_at INTEGER, closed_by TEXT);
CREATE INDEX IF NOT EXISTS tickets_open ON tickets (guild_id, user_id, closed_at);
CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, message_id TEXT, host_id TEXT NOT NULL, prize TEXT NOT NULL, winners INTEGER NOT NULL, ends_at INTEGER NOT NULL, ended INTEGER NOT NULL DEFAULT 0, winner_ids TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS giveaway_entries (giveaway_id INTEGER NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (giveaway_id, user_id));
CREATE TABLE IF NOT EXISTS dashboard_log (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, action TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS dashboard_log_guild ON dashboard_log (guild_id, id);
CREATE TABLE IF NOT EXISTS web_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL, expires_at INTEGER NOT NULL);
`;

function merge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = merge(base[k], v);
    else if (k in base) out[k] = v;
  }
  return out;
}

export class Store {
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
    this.cache = new Map();
  }

  close() { this.db.close(); }

  q(sql) { return this.db.prepare(sql); }

  // ---- settings
  settings(guildId) {
    if (this.cache.has(guildId)) return this.cache.get(guildId);
    const row = this.q('SELECT data FROM guild_settings WHERE guild_id = ?').get(guildId);
    const s = merge(DEFAULT_SETTINGS, row ? JSON.parse(row.data) : {});
    this.cache.set(guildId, s);
    return s;
  }

  /** Changes one section, e.g. update(id, 'welcome', { channelId }). Unknown keys are ignored. */
  updateSettings(guildId, section, patch) {
    if (!(section in DEFAULT_SETTINGS)) throw new Error('Unknown settings section ' + section);
    const s = this.settings(guildId);
    const next = { ...s, [section]: merge(s[section], patch) };
    this.q('INSERT INTO guild_settings (guild_id, data) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET data = excluded.data').run(guildId, JSON.stringify(next));
    this.cache.set(guildId, next);
    return next[section];
  }

  // ---- key/value
  get(key) { const r = this.q('SELECT value FROM kv WHERE key = ?').get(key); return r ? JSON.parse(r.value) : undefined; }
  set(key, value) { this.q('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value)); }
  del(key) { this.q('DELETE FROM kv WHERE key = ?').run(key); }

  // ---- privacy: everything MNH holds about one Discord user, and erasing it
  exportUser(userId) {
    return {
      levels: this.q('SELECT guild_id, xp, messages, voice_minutes FROM levels WHERE user_id = ?').all(userId),
      vrchat: this.q('SELECT vrc_user_id, display_name, verified_at FROM vrchat_links WHERE user_id = ?').get(userId) || null,
      pendingVrchat: this.q('SELECT vrc_user_id, display_name, created_at FROM vrchat_pending WHERE user_id = ?').get(userId) || null,
      warnings: this.q('SELECT guild_id, reason, created_at FROM warnings WHERE user_id = ?').all(userId),
      reminders: this.q('SELECT text, due_at FROM reminders WHERE user_id = ?').all(userId),
      birthday: this.q('SELECT month, day FROM birthdays WHERE user_id = ?').get(userId) || null,
      tickets: this.q('SELECT guild_id, opened_at, closed_at FROM tickets WHERE user_id = ?').all(userId),
      giveawayEntries: this.q('SELECT g.guild_id, g.prize, g.ends_at FROM giveaway_entries e JOIN giveaways g ON g.id = e.giveaway_id WHERE e.user_id = ?').all(userId),
      dashboardChanges: this.q('SELECT guild_id, action, at FROM dashboard_log WHERE user_id = ?').all(userId),
    };
  }

  /** Erases a user's data. Warnings are kept by default: server moderators may need them (legitimate interest). */
  deleteUser(userId, { includeWarnings = false } = {}) {
    this.q('DELETE FROM levels WHERE user_id = ?').run(userId);
    this.q('DELETE FROM vrchat_links WHERE user_id = ?').run(userId);
    this.q('DELETE FROM vrchat_pending WHERE user_id = ?').run(userId);
    this.q('DELETE FROM reminders WHERE user_id = ?').run(userId);
    this.q('DELETE FROM web_sessions WHERE user_id = ?').run(userId);
    this.q('DELETE FROM dashboard_log WHERE user_id = ?').run(userId);
    this.q('DELETE FROM birthdays WHERE user_id = ?').run(userId);
    this.q('DELETE FROM birthday_given WHERE user_id = ?').run(userId);
    this.q('DELETE FROM giveaway_entries WHERE user_id = ?').run(userId);
    if (includeWarnings) this.q('DELETE FROM warnings WHERE user_id = ?').run(userId);
  }

  /** When the bot leaves a server, its settings and server-specific data go too. */
  forgetGuild(guildId) {
    this.q('DELETE FROM giveaway_entries WHERE giveaway_id IN (SELECT id FROM giveaways WHERE guild_id = ?)').run(guildId);
    for (const t of ['guild_settings', 'levels', 'level_rewards', 'auto_roles', 'reaction_roles', 'warnings', 'dashboard_log', 'birthday_given', 'tickets', 'giveaways']) this.q(`DELETE FROM ${t} WHERE guild_id = ?`).run(guildId);
    this.cache.delete(guildId);
  }
}

export function openStore(dataDir) {
  return new Store(dataDir === ':memory:' ? ':memory:' : path.join(dataDir, 'mnh.db'));
}
