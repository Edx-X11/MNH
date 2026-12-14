// Birthdays: day and month only (never a year, so no ages), shared by every server the person is in.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const validDate = (month, day) => Number.isInteger(month) && Number.isInteger(day) && month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN[month - 1];
export const formatBirthday = (month, day) => `${day} ${MONTHS[month - 1]}`;

export function validTimezone(tz) {
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return Boolean(tz) && tz.length <= 64; } catch { return false; }
}

/** Today's date in a time zone: { year, month, day, iso: '2026-12-14' }. */
export function todayIn(tz, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((p) => [p.type, p.value]));
  const year = Number(parts.year); const month = Number(parts.month); const day = Number(parts.day);
  return { year, month, day, iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The (month, day) pairs celebrated today: 29 February birthdays are on the 28th in other years. */
export function celebratedOn(today) {
  const out = [[today.month, today.day]];
  if (today.month === 2 && today.day === 28 && !leap(today.year)) out.push([2, 29]);
  return out;
}

/** Days from today until a birthday (0 = today). */
export function daysUntil(today, month, day) {
  const start = Date.UTC(today.year, today.month - 1, today.day);
  for (const y of [today.year, today.year + 1]) {
    const d = month === 2 && day === 29 && !leap(y) ? 28 : day;
    const t = Date.UTC(y, month - 1, d);
    if (t >= start) return Math.round((t - start) / 86400000);
  }
  return 366;
}

export class Birthdays {
  constructor(store) { this.store = store; }
  set(userId, month, day) {
    if (!validDate(month, day)) throw new Error('Not a real date');
    this.store.q('INSERT INTO birthdays (user_id, month, day) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET month = excluded.month, day = excluded.day').run(userId, month, day);
  }
  get(userId) { return this.store.q('SELECT month, day FROM birthdays WHERE user_id = ?').get(userId) || null; }
  remove(userId) { this.store.q('DELETE FROM birthdays WHERE user_id = ?').run(userId); }
  /** Everyone whose birthday is today, across all servers (the caller keeps the ones in a server). */
  today(today) {
    return celebratedOn(today).flatMap(([m, d]) => this.store.q('SELECT user_id FROM birthdays WHERE month = ? AND day = ?').all(m, d).map((r) => r.user_id));
  }
  /** Users among `ids` with a birthday, soonest first. */
  upcoming(ids, today, limit = 10) {
    const want = new Set(ids);
    return this.store.q('SELECT user_id, month, day FROM birthdays').all()
      .filter((r) => want.has(r.user_id))
      .map((r) => ({ ...r, days: daysUntil(today, r.month, r.day) }))
      .sort((a, b) => a.days - b.days).slice(0, limit);
  }
  // who got the role (and the message) in a server, and on which date, so each birthday is celebrated once
  given(guildId) { return this.store.q('SELECT user_id, date FROM birthday_given WHERE guild_id = ?').all(guildId); }
  markGiven(guildId, userId, iso) { this.store.q('INSERT INTO birthday_given (guild_id, user_id, date) VALUES (?, ?, ?) ON CONFLICT(guild_id, user_id) DO UPDATE SET date = excluded.date').run(guildId, userId, iso); }
  clearGiven(guildId, userId) { this.store.q('DELETE FROM birthday_given WHERE guild_id = ? AND user_id = ?').run(guildId, userId); }
}
