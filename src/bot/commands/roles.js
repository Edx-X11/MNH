import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, roleProblem, parseMessageLink } from '../ui.js';
import { COLORS } from '../../theme.js';
import { parseEmoji } from '../../core/emoji.js';

const MODES = [
  { name: 'Toggle: react to get it, unreact to lose it', value: 'toggle' },
  { name: 'Add only: reacting gives it, unreacting keeps it', value: 'add' },
  { name: 'Pick one: only one role from this message at a time', value: 'unique' },
];

async function fetchMessage(i, ref) {
  const where = parseMessageLink(ref, i.channelId);
  if (!where) return { error: 'Give a message link (right-click the message → Copy Message Link) or its ID.' };
  if (where.guildId && where.guildId !== i.guildId) return { error: 'That message is in another server.' };
  const channel = await i.guild.channels.fetch(where.channelId).catch(() => null);
  if (!channel?.isTextBased()) return { error: 'I can\'t see that channel.' };
  const message = await channel.messages.fetch(where.messageId).catch(() => null);
  if (!message) return { error: 'I can\'t find that message (is it in a channel I can read?).' };
  return { message };
}

export const commands = [
  {
    data: new SlashCommandBuilder().setName('reactionrole').setDescription('Click-an-emoji roles')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addSubcommand((s) => s.setName('panel').setDescription('Post a new role panel that you can add emojis to')
        .addStringOption((o) => o.setName('title').setDescription('Title, e.g. "Pick your platform"').setRequired(true).setMaxLength(200))
        .addStringOption((o) => o.setName('description').setDescription('Text under the title (use \\n for new lines)').setMaxLength(2000))
        .addChannelOption((o) => o.setName('channel').setDescription('Where (default: here)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
      .addSubcommand((s) => s.setName('add').setDescription('Add an emoji → role to a message')
        .addStringOption((o) => o.setName('message').setDescription('Message link or ID (a panel, or any message)').setRequired(true))
        .addStringOption((o) => o.setName('emoji').setDescription('The emoji to click').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('Role it gives').setRequired(true))
        .addStringOption((o) => o.setName('mode').setDescription('How it behaves').addChoices(...MODES)))
      .addSubcommand((s) => s.setName('remove').setDescription('Remove an emoji from a message')
        .addStringOption((o) => o.setName('message').setDescription('Message link or ID').setRequired(true))
        .addStringOption((o) => o.setName('emoji').setDescription('The emoji').setRequired(true)))
      .addSubcommand((s) => s.setName('list').setDescription('All reaction roles in this server')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      const S = ctx.store;
      if (sub === 'panel') {
        const ch = i.options.getChannel('channel') || i.channel;
        const desc = (i.options.getString('description') || 'Click an emoji below to get the role. Click again to remove it.').replace(/\\n/g, '\n');
        const msg = await ch.send({ embeds: [embed(COLORS.accent).setTitle(i.options.getString('title')).setDescription(desc)] }).catch(() => null);
        if (!msg) return replyFail(i, `I couldn't post in ${ch}.`);
        return replyOk(i, `Panel posted: ${msg.url}\nNow add roles: \`/reactionrole add message:${msg.url} emoji:🎮 role:@Gamer\``);
      }
      if (sub === 'add') {
        const { message, error } = await fetchMessage(i, i.options.getString('message'));
        if (error) return replyFail(i, error);
        const em = parseEmoji(i.options.getString('emoji'));
        if (!em) return replyFail(i, 'That isn\'t an emoji I can use. Pick one from the emoji picker, or a custom emoji from this server.');
        const role = i.options.getRole('role');
        const p = roleProblem(i.guild, role);
        if (p) return replyFail(i, p);
        if (role.permissions.has(PermissionFlagsBits.Administrator) || role.permissions.has(PermissionFlagsBits.ManageGuild)) return replyFail(i, `**${role.name}** has admin-level permissions; I won't hand it out by reaction.`);
        try { await message.react(em.react); } catch { return replyFail(i, 'I couldn\'t react with that emoji (custom emojis must be from a server I\'m in).'); }
        const mode = i.options.getString('mode') || 'toggle';
        S.q('INSERT INTO reaction_roles (guild_id, channel_id, message_id, emoji, role_id, mode) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(message_id, emoji) DO UPDATE SET role_id = excluded.role_id, mode = excluded.mode')
          .run(i.guildId, message.channelId, message.id, em.key, role.id, mode);
        if (mode === 'unique') S.q('UPDATE reaction_roles SET mode = \'unique\' WHERE message_id = ?').run(message.id);
        // keep the panel's description listing its roles
        if (message.author.id === i.client.user.id && message.embeds[0]) {
          const rows = S.q('SELECT emoji, role_id FROM reaction_roles WHERE message_id = ?').all(message.id);
          const base = (message.embeds[0].description || '').split('\n\n—')[0];
          const list = rows.map((r) => `${/^\d+$/.test(r.emoji) ? (i.guild.emojis.cache.get(r.emoji)?.toString() || '❔') : r.emoji} → <@&${r.role_id}>`).join('\n');
          await message.edit({ embeds: [embed(COLORS.accent).setTitle(message.embeds[0].title).setDescription(`${base}\n\n—\n${list}`)] }).catch(() => {});
        }
        return replyOk(i, `${em.display} → ${role} on ${message.url} (${MODES.find((m) => m.value === mode).name.split(':')[0]}).`);
      }
      if (sub === 'remove') {
        const where = parseMessageLink(i.options.getString('message'), i.channelId);
        const em = parseEmoji(i.options.getString('emoji'));
        if (!where || !em) return replyFail(i, 'Give the message link and the emoji.');
        const r = S.q('DELETE FROM reaction_roles WHERE message_id = ? AND emoji = ? AND guild_id = ?').run(where.messageId, em.key, i.guildId);
        if (!r.changes) return replyFail(i, 'There was no reaction role for that emoji on that message.');
        const { message } = await fetchMessage(i, i.options.getString('message'));
        await message?.reactions.cache.find((x) => (x.emoji.id || x.emoji.name?.replace(/️/g, '')) === em.key)?.users.remove(i.client.user.id).catch(() => {});
        return replyOk(i, 'Removed.');
      }
      const rows = S.q('SELECT * FROM reaction_roles WHERE guild_id = ? ORDER BY message_id').all(i.guildId);
      if (!rows.length) return replyFail(i, 'No reaction roles yet. Start with `/reactionrole panel`.');
      const byMsg = new Map();
      for (const r of rows) { if (!byMsg.has(r.message_id)) byMsg.set(r.message_id, []); byMsg.get(r.message_id).push(r); }
      const e = embed(COLORS.accent).setTitle('Reaction roles');
      for (const [mid, rs] of [...byMsg].slice(0, 20)) e.addFields({ name: `Message ${mid}`, value: `[jump](https://discord.com/channels/${i.guildId}/${rs[0].channel_id}/${mid}) · ${rs[0].mode}\n` + rs.map((r) => `${/^\d+$/.test(r.emoji) ? `<:e:${r.emoji}>` : r.emoji} → <@&${r.role_id}>`).join('\n') });
      return respond(i, { embeds: [e] }, { ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder().setName('autorole').setDescription('Roles given automatically when someone joins')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addSubcommand((s) => s.setName('add').setDescription('Give a role on join').addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true))
        .addStringOption((o) => o.setName('for').setDescription('Who gets it').addChoices({ name: 'People', value: 'humans' }, { name: 'Bots', value: 'bots' }, { name: 'Everyone', value: 'all' })))
      .addSubcommand((s) => s.setName('remove').setDescription('Stop giving a role on join').addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand((s) => s.setName('list').setDescription('Show auto roles')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      const S = ctx.store;
      if (sub === 'add') {
        const role = i.options.getRole('role');
        const p = roleProblem(i.guild, role);
        if (p) return replyFail(i, p);
        if (role.permissions.has(PermissionFlagsBits.Administrator)) return replyFail(i, `**${role.name}** has Administrator; I won't give it to everyone who joins.`);
        const target = i.options.getString('for') || 'humans';
        S.q('INSERT OR IGNORE INTO auto_roles (guild_id, role_id, target) VALUES (?, ?, ?)').run(i.guildId, role.id, target);
        const gate = i.guild.features.includes('MEMBER_VERIFICATION_GATE_ENABLED') ? '\nNote: this server has membership screening, so the role is given as soon as Discord adds the member (before they accept the rules).' : '';
        return replyOk(i, `New ${target === 'all' ? 'members' : target === 'bots' ? 'bots' : 'people'} get ${role}.${gate}`);
      }
      if (sub === 'remove') { S.q('DELETE FROM auto_roles WHERE guild_id = ? AND role_id = ?').run(i.guildId, i.options.getRole('role').id); return replyOk(i, 'Removed.'); }
      const rows = S.q('SELECT role_id, target FROM auto_roles WHERE guild_id = ?').all(i.guildId);
      return respond(i, { embeds: [embed(COLORS.accent).setTitle('Auto roles').setDescription(rows.length ? rows.map((r) => `<@&${r.role_id}> · ${r.target}`).join('\n') : 'None.')] }, { ephemeral: true });
    },
  },
];
