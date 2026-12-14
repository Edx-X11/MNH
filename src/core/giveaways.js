// Giveaways: entries by button, fair random winners (crypto), and rerolls.
import crypto from 'node:crypto';

/** Up to `n` different winners, each equally likely. */
export function pickWinners(entries, n, randomInt = crypto.randomInt) {
  const pool = [...new Set(entries)];
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(randomInt(pool.length), 1)[0]);
  return out;
}

export class Giveaways {
  constructor(store) { this.store = store; }
  create({ guildId, channelId, hostId, prize, winners, endsAt }) {
    const r = this.store.q('INSERT INTO giveaways (guild_id, channel_id, host_id, prize, winners, ends_at) VALUES (?, ?, ?, ?, ?, ?)').run(guildId, channelId, hostId, prize, winners, endsAt);
    return Number(r.lastInsertRowid);
  }
  setMessage(id, messageId) { this.store.q('UPDATE giveaways SET message_id = ? WHERE id = ?').run(messageId, id); }
  get(id) { const g = this.store.q('SELECT * FROM giveaways WHERE id = ?').get(id); return g ? { ...g, winner_ids: JSON.parse(g.winner_ids) } : null; }
  byMessage(guildId, messageId) { const g = this.store.q('SELECT id FROM giveaways WHERE guild_id = ? AND message_id = ?').get(guildId, messageId); return g ? this.get(g.id) : null; }
  /** Adds or removes an entry; returns true if they're now entered. */
  toggle(id, userId) {
    if (this.store.q('DELETE FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').run(id, userId).changes) return false;
    this.store.q('INSERT INTO giveaway_entries (giveaway_id, user_id) VALUES (?, ?)').run(id, userId);
    return true;
  }
  entries(id) { return this.store.q('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?').all(id).map((r) => r.user_id); }
  count(id) { return this.store.q('SELECT COUNT(*) AS n FROM giveaway_entries WHERE giveaway_id = ?').get(id).n; }
  due(now = Date.now()) { return this.store.q('SELECT id FROM giveaways WHERE ended = 0 AND ends_at <= ?').all(now).map((r) => this.get(r.id)); }
  open(guildId) { return this.store.q('SELECT id FROM giveaways WHERE guild_id = ? AND ended = 0 ORDER BY ends_at').all(guildId).map((r) => this.get(r.id)); }
  /** Ends it (once) and draws winners. Returns the winners, or null if it had already ended. */
  end(id, randomInt) {
    const g = this.get(id);
    if (!g || g.ended) return null;
    const winners = pickWinners(this.entries(id), g.winners, randomInt);
    this.store.q('UPDATE giveaways SET ended = 1, winner_ids = ? WHERE id = ?').run(JSON.stringify(winners), id);
    return winners;
  }
  /** New winners from everyone who entered but hasn't won yet. */
  reroll(id, n, randomInt) {
    const g = this.get(id);
    if (!g || !g.ended) return null;
    const won = new Set(g.winner_ids);
    const winners = pickWinners(this.entries(id).filter((u) => !won.has(u)), n, randomInt);
    this.store.q('UPDATE giveaways SET winner_ids = ? WHERE id = ?').run(JSON.stringify([...g.winner_ids, ...winners]), id);
    return winners;
  }
}
