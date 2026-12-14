// Gives the birthday role and posts the wish once per birthday, and takes the role back the next day.
// No discord.js here, so it can be tested with stand-ins.
import { todayIn } from '../core/birthdays.js';
import { fillTemplate } from '../core/template.js';

/** Returns { given: [...ids], removed: [...ids] } for logs and tests. `post(channel, text, member)` sends the wish. */
export async function runBirthdays(ctx, guild, { post, now = new Date() } = {}) {
  const s = ctx.store.settings(guild.id).birthdays;
  const out = { given: [], removed: [] };
  if (!s.enabled) return out;
  const today = todayIn(s.timezone || 'Europe/London', now);
  const role = s.roleId && guild.roles.cache.get(s.roleId);

  // yesterday's (or older) birthdays: role off, forget the mark
  for (const g of ctx.birthdays.given(guild.id)) {
    if (g.date === today.iso) continue;
    const m = await guild.members.fetch(g.user_id).catch(() => null);
    if (role && m?.roles.cache.has(role.id)) await m.roles.remove(role.id, 'Birthday over').catch(() => {});
    ctx.birthdays.clearGiven(guild.id, g.user_id);
    out.removed.push(g.user_id);
  }

  const done = new Set(ctx.birthdays.given(guild.id).map((g) => g.user_id));
  for (const userId of ctx.birthdays.today(today)) {
    if (done.has(userId)) continue;
    const m = await guild.members.fetch(userId).catch(() => null);
    if (!m || m.user?.bot) continue;
    ctx.birthdays.markGiven(guild.id, userId, today.iso); // marked first: a failed post is never repeated all day
    if (role) await m.roles.add(role.id, 'Happy birthday!').catch(() => {});
    const ch = s.channelId && guild.channels.cache.get(s.channelId);
    if (ch && post) {
      const text = fillTemplate(s.message, { user: `<@${m.id}>`, username: m.user?.username, displayname: m.displayName, server: guild.name, count: guild.memberCount });
      await post(ch, text, m).catch(() => {});
    }
    out.given.push(userId);
  }
  return out;
}
