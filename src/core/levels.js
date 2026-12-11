// Levels: XP needed per level grows gently (the same curve many communities know from MEE6).
import crypto from 'node:crypto';

/** XP needed to go from `level` to `level + 1`. */
export const xpForNext = (level) => 5 * level * level + 50 * level + 100;

/** Total XP needed to reach `level` from 0. */
export function totalXpFor(level) {
  let t = 0;
  for (let l = 0; l < level; l++) t += xpForNext(l);
  return t;
}

/** Level, progress into it and what's needed, from a total XP. */
export function levelFromXp(xp) {
  let level = 0;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= xpForNext(level)) { rest -= xpForNext(level); level++; }
  return { level, into: rest, needed: xpForNext(level) };
}

/** A text progress bar like ██████░░░░ for embeds. */
export function progressBar(into, needed, width = 12) {
  const filled = Math.max(0, Math.min(width, Math.round((into / Math.max(1, needed)) * width)));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

export const randomXp = (min, max) => crypto.randomInt(Math.min(min, max), Math.max(min, max) + 1);

export class Levels {
  constructor(store) { this.store = store; }

  row(guildId, userId) {
    return this.store.q('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, userId)
      || { guild_id: guildId, user_id: userId, xp: 0, messages: 0, voice_minutes: 0, last_xp_at: 0 };
  }

  /**
   * A chat message: adds XP if the cooldown has passed. Returns { gained, before, after } with
   * levels, or null when no XP was given.
   */
  onMessage(guildId, userId, now = Date.now(), settings) {
    const s = settings;
    const r = this.row(guildId, userId);
    const counted = r.messages + 1;
    if (now - r.last_xp_at < s.cooldownSec * 1000) {
      this.store.q('INSERT INTO levels (guild_id, user_id, messages) VALUES (?, ?, 1) ON CONFLICT(guild_id, user_id) DO UPDATE SET messages = messages + 1').run(guildId, userId);
      return null;
    }
    const gained = randomXp(s.xpMin, s.xpMax);
    return this.add(guildId, userId, gained, { messages: counted, lastXpAt: now });
  }

  /** A minute spent talking in voice. */
  onVoiceMinute(guildId, userId, settings) {
    if (!settings.voiceXpPerMinute) return null;
    const r = this.row(guildId, userId);
    return this.add(guildId, userId, settings.voiceXpPerMinute, { voiceMinutes: r.voice_minutes + 1 });
  }

  add(guildId, userId, amount, extra = {}) {
    const r = this.row(guildId, userId);
    const before = levelFromXp(r.xp);
    const xp = Math.max(0, r.xp + Math.round(amount));
    this.store.q(`INSERT INTO levels (guild_id, user_id, xp, messages, voice_minutes, last_xp_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET xp = excluded.xp, messages = excluded.messages, voice_minutes = excluded.voice_minutes, last_xp_at = excluded.last_xp_at`)
      .run(guildId, userId, xp, extra.messages ?? r.messages, extra.voiceMinutes ?? r.voice_minutes, extra.lastXpAt ?? r.last_xp_at);
    return { gained: Math.round(amount), xp, before: before.level, after: levelFromXp(xp).level };
  }

  setXp(guildId, userId, xp) { return this.add(guildId, userId, Math.max(0, xp) - this.row(guildId, userId).xp); }

  rank(guildId, userId) {
    const r = this.row(guildId, userId);
    const pos = this.store.q('SELECT COUNT(*) AS n FROM levels WHERE guild_id = ? AND xp > ?').get(guildId, r.xp).n + 1;
    return { ...r, ...levelFromXp(r.xp), rank: pos };
  }

  leaderboard(guildId, limit = 10, offset = 0) {
    return this.store.q('SELECT user_id, xp, messages, voice_minutes FROM levels WHERE guild_id = ? AND xp > 0 ORDER BY xp DESC, user_id LIMIT ? OFFSET ?')
      .all(guildId, limit, offset).map((r, i) => ({ ...r, ...levelFromXp(r.xp), rank: offset + i + 1 }));
  }

  count(guildId) { return this.store.q('SELECT COUNT(*) AS n FROM levels WHERE guild_id = ? AND xp > 0').get(guildId).n; }

  reset(guildId, userId) {
    if (userId) this.store.q('DELETE FROM levels WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
    else this.store.q('DELETE FROM levels WHERE guild_id = ?').run(guildId);
  }

  // ---- role rewards
  rewards(guildId) { return this.store.q('SELECT level, role_id FROM level_rewards WHERE guild_id = ? ORDER BY level').all(guildId); }
  addReward(guildId, level, roleId) { this.store.q('INSERT OR IGNORE INTO level_rewards (guild_id, level, role_id) VALUES (?, ?, ?)').run(guildId, level, roleId); }
  removeReward(guildId, roleId) { this.store.q('DELETE FROM level_rewards WHERE guild_id = ? AND role_id = ?').run(guildId, roleId); }

  /** Which reward roles someone at `level` should have (all earned ones, or only the highest). */
  rolesFor(guildId, level, stack = true) {
    const earned = this.rewards(guildId).filter((r) => r.level <= level);
    if (stack) return { keep: earned.map((r) => r.role_id), drop: [] };
    const top = earned.length ? earned[earned.length - 1].level : -1;
    return { keep: earned.filter((r) => r.level === top).map((r) => r.role_id), drop: earned.filter((r) => r.level !== top).map((r) => r.role_id) };
  }
}
