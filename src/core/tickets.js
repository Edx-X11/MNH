// Support tickets: one private channel per open ticket, one open ticket per person per server.
export function ticketChannelName(username, id) {
  const clean = String(username || 'member').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'member';
  return `ticket-${clean}-${id}`;
}

export class Tickets {
  constructor(store) { this.store = store; }
  openFor(guildId, userId) { return this.store.q('SELECT * FROM tickets WHERE guild_id = ? AND user_id = ? AND closed_at IS NULL').get(guildId, userId) || null; }
  byChannel(channelId) { return this.store.q('SELECT * FROM tickets WHERE channel_id = ?').get(channelId) || null; }
  /** Reserves the next ticket number before the channel exists, so the channel can be named after it. */
  nextId() { return (this.store.q('SELECT MAX(id) AS n FROM tickets').get().n || 0) + 1; }
  open(guildId, userId, channelId, now = Date.now()) {
    return Number(this.store.q('INSERT INTO tickets (guild_id, user_id, channel_id, opened_at) VALUES (?, ?, ?, ?)').run(guildId, userId, channelId, now).lastInsertRowid);
  }
  close(channelId, byUserId, now = Date.now()) {
    return this.store.q('UPDATE tickets SET closed_at = ?, closed_by = ? WHERE channel_id = ? AND closed_at IS NULL').run(now, byUserId, channelId).changes > 0;
  }
  openCount(guildId) { return this.store.q('SELECT COUNT(*) AS n FROM tickets WHERE guild_id = ? AND closed_at IS NULL').get(guildId).n; }
}
