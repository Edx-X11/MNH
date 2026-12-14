// Keeps one live post per server listing its VRChat group's open instances: a message in a text channel,
// or a post in a forum channel. Edited only when something changes, so it never spams.
import { describeInstances, instanceLines } from '../services/groupinstances.js';

const FORUM = 15; // Discord's forum channel type
const key = (guildId) => `vrchat.instancesPost.${guildId}`;

/**
 * `build({ title, description, footer })` makes the message payload (an embed), so this file needs no discord.js.
 * Returns what happened, for logs and tests: 'off', 'same', 'edited', 'posted' or 'no-channel'.
 */
export async function updateInstancePost(ctx, guild, build) {
  const v = ctx.store.settings(guild.id).vrchat;
  if (!v.groupId || !v.instancesChannelId || !ctx.vrchat.configured) return 'off';
  const channel = guild.channels.cache.get(v.instancesChannelId) || (await guild.channels.fetch(v.instancesChannelId).catch(() => null));
  if (!channel) return 'no-channel';

  let description; let signature; let total = 0;
  try {
    const d = describeInstances(await ctx.vrchat.groupInstances(v.groupId));
    total = d.total;
    signature = 'ok:' + d.signature;
    description = d.rows.length ? instanceLines(d.rows)
      : 'Nobody\'s in a group instance right now.\nOpen one in VRChat (from the group\'s page: **Group Public** or **Group+**) and it shows up here.';
  } catch (e) {
    if (e.code !== 'forbidden') throw e;
    signature = 'forbidden';
    description = '⚠️ MNH can\'t see this group\'s instances: its VRChat account needs to be a member of the group. Invite it in VRChat, then this updates by itself.';
  }

  const name = v.groupName || 'Our VRChat group';
  const payload = build({
    title: total ? `🟢 ${total} ${total === 1 ? 'person' : 'people'} in ${name} instances` : `⚪ ${name} instances`,
    description,
    footer: 'Checked every 3 minutes · click a world to join',
  });

  const saved = ctx.store.get(key(guild.id));
  const same = saved && saved.channelId === channel.id;
  if (same && saved.signature === signature) return 'same';

  if (same) {
    const where = saved.threadId ? await guild.channels.fetch(saved.threadId).catch(() => null) : channel;
    if (where?.archived) await where.setArchived(false).catch(() => {});
    const msg = where && (await where.messages.fetch(saved.messageId).catch(() => null));
    if (msg) {
      await msg.edit(payload);
      ctx.store.set(key(guild.id), { ...saved, signature });
      return 'edited';
    }
  }

  if (channel.type === FORUM) {
    const post = { name: `🐑 Live: ${name} instances`.slice(0, 100), message: payload, autoArchiveDuration: 10080 };
    // a forum can require a tag: use one that sounds right (open, live, hangout…), or the first, if Discord refuses without
    const tags = channel.availableTags || [];
    const fitting = tags.find((t) => /live|open|now|hang|instance|join/i.test(t.name)) || tags[0];
    const thread = await channel.threads.create(post).catch((e) => {
      if (!fitting) throw e;
      return channel.threads.create({ ...post, appliedTags: [fitting.id] });
    });
    await thread.pin?.().catch(() => {}); // needs Manage Threads; fine without
    const starter = await thread.fetchStarterMessage();
    ctx.store.set(key(guild.id), { channelId: channel.id, threadId: thread.id, messageId: starter.id, signature });
  } else {
    const msg = await channel.send(payload);
    ctx.store.set(key(guild.id), { channelId: channel.id, threadId: null, messageId: msg.id, signature });
  }
  return 'posted';
}

export function forgetInstancePost(store, guildId) { store.del(key(guildId)); }
