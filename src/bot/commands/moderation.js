import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, parseDuration, ts } from '../ui.js';
import { COLORS } from '../../theme.js';
import { modLog } from '../helpers.js';

/** Can the moderator act on this member (role order, owner, self, the bot)? */
function targetProblem(i, member, action) {
  if (!member) return 'That person isn\'t in this server.';
  if (member.id === i.user.id) return `You can't ${action} yourself.`;
  if (member.id === i.client.user.id) return `I can't ${action} myself.`;
  if (member.id === i.guild.ownerId) return 'That\'s the server owner.';
  if (i.user.id !== i.guild.ownerId && member.roles.highest.position >= i.member.roles.highest.position) return `${member} has a role as high as yours or higher.`;
  if (member.roles.highest.position >= i.guild.members.me.roles.highest.position) return `${member}'s role is above mine: move my role higher.`;
  return null;
}

function log(i, ctx, action, target, reason, extra = '') {
  modLog(ctx, i.guild, embed(COLORS.danger).setAuthor({ name: action }).setDescription(`**Member:** ${target} (${target.id})\n**By:** ${i.user}\n**Reason:** ${reason || '—'}${extra}`));
}

async function tell(user, guild, text) { await user.send({ embeds: [embed(COLORS.warning).setTitle(guild.name).setDescription(text)] }).catch(() => {}); }

const reasonOpt = (o) => o.setName('reason').setDescription('Why (they\'re told, and it\'s logged)').setMaxLength(400);

export const commands = [
  {
    data: new SlashCommandBuilder().setName('warn').setDescription('Warn a member').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)).addStringOption((o) => reasonOpt(o).setRequired(true)),
    async execute(i, ctx) {
      const member = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null);
      const p = targetProblem(i, member, 'warn'); if (p) return replyFail(i, p);
      const reason = i.options.getString('reason');
      ctx.store.q('INSERT INTO warnings (guild_id, user_id, mod_id, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(i.guildId, member.id, i.user.id, reason, Date.now());
      const n = ctx.store.q('SELECT COUNT(*) AS n FROM warnings WHERE guild_id = ? AND user_id = ?').get(i.guildId, member.id).n;
      await tell(member.user, i.guild, `You were warned: ${reason}`);
      log(i, ctx, 'Warning', member.user, reason, `\n**Total warnings:** ${n}`);
      return respond(i, { embeds: [embed(COLORS.warning).setDescription(`⚠️ Warned ${member} (warning #${n}). ${reason}`)] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('warnings').setDescription('Someone\'s warnings').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    async execute(i, ctx) {
      const user = i.options.getUser('user');
      const rows = ctx.store.q('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 25').all(i.guildId, user.id);
      return respond(i, { embeds: [embed(COLORS.warning).setTitle(`Warnings for ${user.username}`)
        .setDescription(rows.length ? rows.map((w) => `\`#${w.id}\` ${ts(w.created_at)} by <@${w.mod_id}>: ${w.reason}`).join('\n') : 'None.')] }, { ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder().setName('clearwarns').setDescription('Remove warnings').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('Whose').setRequired(true))
      .addIntegerOption((o) => o.setName('id').setDescription('One warning\'s number (leave empty for all)')),
    async execute(i, ctx) {
      const user = i.options.getUser('user'); const id = i.options.getInteger('id');
      const r = id ? ctx.store.q('DELETE FROM warnings WHERE guild_id = ? AND user_id = ? AND id = ?').run(i.guildId, user.id, id)
        : ctx.store.q('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(i.guildId, user.id);
      return replyOk(i, `Removed ${r.changes} warning(s) for ${user}.`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('timeout').setDescription('Time someone out').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
      .addStringOption((o) => o.setName('for').setDescription('How long, e.g. 10m, 1h, 2d (max 28d)').setRequired(true)).addStringOption(reasonOpt),
    async execute(i, ctx) {
      const member = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null);
      const p = targetProblem(i, member, 'time out'); if (p) return replyFail(i, p);
      const ms = parseDuration(i.options.getString('for'));
      if (!ms || ms < 5000 || ms > 28 * 86400000) return replyFail(i, 'Give a time from 5s to 28d, like `30m` or `1h 30m`.');
      const reason = i.options.getString('reason');
      await member.timeout(ms, reason || undefined);
      await tell(member.user, i.guild, `You were timed out until ${ts(Date.now() + ms, 'f')}${reason ? ': ' + reason : '.'}`);
      log(i, ctx, 'Timeout', member.user, reason, `\n**Until:** ${ts(Date.now() + ms, 'f')}`);
      return respond(i, { embeds: [embed(COLORS.warning).setDescription(`🔇 Timed out ${member} until ${ts(Date.now() + ms, 'f')}.`)] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('untimeout').setDescription('End a timeout').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    async execute(i, ctx) {
      const member = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null);
      if (!member) return replyFail(i, 'That person isn\'t in this server.');
      await member.timeout(null);
      log(i, ctx, 'Timeout ended', member.user, null);
      return replyOk(i, `${member} can talk again.`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('kick').setDescription('Kick a member').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)).addStringOption(reasonOpt),
    async execute(i, ctx) {
      const member = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null);
      const p = targetProblem(i, member, 'kick'); if (p) return replyFail(i, p);
      const reason = i.options.getString('reason');
      await tell(member.user, i.guild, `You were kicked${reason ? ': ' + reason : '.'}`);
      await member.kick(reason || undefined);
      log(i, ctx, 'Kick', member.user, reason);
      return respond(i, { embeds: [embed(COLORS.danger).setDescription(`👢 Kicked **${member.user.tag}**.`)] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('ban').setDescription('Ban someone').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)).addStringOption(reasonOpt)
      .addIntegerOption((o) => o.setName('delete-days').setDescription('Delete their messages from the last … days').setMinValue(0).setMaxValue(7)),
    async execute(i, ctx) {
      const user = i.options.getUser('user');
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member) { const p = targetProblem(i, member, 'ban'); if (p) return replyFail(i, p); }
      const reason = i.options.getString('reason');
      if (member) await tell(user, i.guild, `You were banned${reason ? ': ' + reason : '.'}`);
      await i.guild.members.ban(user.id, { reason: reason || undefined, deleteMessageSeconds: (i.options.getInteger('delete-days') || 0) * 86400 });
      log(i, ctx, 'Ban', user, reason);
      return respond(i, { embeds: [embed(COLORS.danger).setDescription(`🔨 Banned **${user.tag}**.`)] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('unban').setDescription('Lift a ban').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
      .addStringOption((o) => o.setName('user-id').setDescription('Their user ID').setRequired(true)).addStringOption(reasonOpt),
    async execute(i, ctx) {
      const id = i.options.getString('user-id').replace(/\D/g, '');
      const user = await i.guild.members.unban(id, i.options.getString('reason') || undefined).catch(() => null);
      if (!user) return replyFail(i, 'No ban found for that ID.');
      log(i, ctx, 'Unban', user, i.options.getString('reason'));
      return replyOk(i, `Unbanned **${user.tag}**.`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('purge').setDescription('Delete recent messages').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .addIntegerOption((o) => o.setName('count').setDescription('How many (up to 100)').setRequired(true).setMinValue(1).setMaxValue(100))
      .addUserOption((o) => o.setName('from').setDescription('Only messages from this person')),
    async execute(i, ctx) {
      if (!i.channel.permissionsFor(i.guild.members.me).has(PermissionFlagsBits.ManageMessages)) return replyFail(i, 'I need **Manage Messages** in this channel.');
      const from = i.options.getUser('from');
      const fetched = await i.channel.messages.fetch({ limit: 100 });
      const pick = [...fetched.values()].filter((m) => !from || m.author.id === from.id).slice(0, i.options.getInteger('count'));
      const deleted = await i.channel.bulkDelete(pick, true);
      log(i, ctx, 'Purge', i.user, null, `\n**Channel:** ${i.channel}\n**Deleted:** ${deleted.size}${from ? ` from ${from}` : ''}`);
      return replyOk(i, `Deleted ${deleted.size} message(s).${deleted.size < pick.length ? ' (Messages older than 14 days can\'t be bulk-deleted.)' : ''}`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('slowmode').setDescription('Set this channel\'s slowmode').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
      .addStringOption((o) => o.setName('delay').setDescription('e.g. 10s, 1m, or 0 to turn off').setRequired(true)),
    async execute(i) {
      if (i.channel.type !== ChannelType.GuildText) return replyFail(i, 'Slowmode works in text channels.');
      const raw = i.options.getString('delay');
      const ms = raw.trim() === '0' ? 0 : parseDuration(raw);
      if (ms == null || ms > 6 * 3600000) return replyFail(i, 'Give a delay up to 6h, like `10s` or `2m`, or `0`.');
      await i.channel.setRateLimitPerUser(Math.round(ms / 1000));
      return replyOk(i, ms ? `Slowmode: one message every ${Math.round(ms / 1000)}s.` : 'Slowmode is off.');
    },
  },
];
