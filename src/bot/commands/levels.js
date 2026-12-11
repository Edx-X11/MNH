import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, roleProblem } from '../ui.js';
import { progressBar, levelFromXp, totalXpFor } from '../../core/levels.js';
import { COLORS } from '../../theme.js';
import { syncRoles } from '../helpers.js';
import { profileUrl } from '../../services/vrchat.js';

const fmt = (n) => Number(n).toLocaleString('en-GB');

export const commands = [
  {
    data: new SlashCommandBuilder().setName('rank').setDescription('Your level and XP (or someone else\'s)')
      .addUserOption((o) => o.setName('user').setDescription('Whose rank')),
    async execute(i, ctx) {
      const user = i.options.getUser('user') || i.user;
      if (user.bot) return replyFail(i, 'Bots don\'t earn XP.');
      const r = ctx.levels.rank(i.guildId, user.id);
      const link = ctx.linking.link(user.id);
      const e = embed(COLORS.level).setAuthor({ name: user.displayName || user.username, iconURL: user.displayAvatarURL() })
        .setTitle(`Level ${r.level}`)
        .setDescription(`\`${progressBar(r.into, r.needed, 16)}\` ${fmt(r.into)} / ${fmt(r.needed)} XP`)
        .addFields(
          { name: 'Rank', value: r.xp ? `#${r.rank}` : 'unranked', inline: true },
          { name: 'Total XP', value: fmt(r.xp), inline: true },
          { name: 'Messages', value: fmt(r.messages), inline: true },
          { name: 'Voice', value: `${fmt(r.voice_minutes)} min`, inline: true },
        );
      if (link) e.addFields({ name: 'VRChat', value: `[${link.display_name}](${profileUrl(link.vrc_user_id)})`, inline: true });
      return respond(i, { embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('leaderboard').setDescription('The most active members')
      .addIntegerOption((o) => o.setName('page').setDescription('Page').setMinValue(1)),
    async execute(i, ctx) {
      const page = (i.options.getInteger('page') || 1) - 1;
      const rows = ctx.levels.leaderboard(i.guildId, 10, page * 10);
      const total = ctx.levels.count(i.guildId);
      if (!rows.length) return replyFail(i, page ? 'That page is empty.' : 'Nobody has earned XP yet. Start chatting!');
      const medal = ['🥇', '🥈', '🥉'];
      const lines = rows.map((r) => `${medal[r.rank - 1] || `\`#${r.rank}\``} <@${r.user_id}> · level **${r.level}** · ${fmt(r.xp)} XP`);
      const e = embed(COLORS.level).setTitle(`🏆 ${i.guild.name} leaderboard`).setDescription(lines.join('\n'))
        .setFooter({ text: `Page ${page + 1} of ${Math.max(1, Math.ceil(total / 10))} · ${total} ranked` });
      if (ctx.cfg.web.enabled) e.setURL(`${ctx.cfg.web.publicUrl}/leaderboard/${i.guildId}`);
      return respond(i, { embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('levels').setDescription('Manage levels and XP')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand((s) => s.setName('give').setDescription('Give or take XP').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
        .addIntegerOption((o) => o.setName('xp').setDescription('XP to add (negative takes away)').setRequired(true)))
      .addSubcommand((s) => s.setName('set-level').setDescription('Set someone\'s level').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
        .addIntegerOption((o) => o.setName('level').setDescription('Level').setRequired(true).setMinValue(0).setMaxValue(500)))
      .addSubcommand((s) => s.setName('reset').setDescription('Reset one person\'s XP, or everyone\'s').addUserOption((o) => o.setName('user').setDescription('Who (leave empty for everyone)'))
        .addBooleanOption((o) => o.setName('confirm').setDescription('Needed to reset everyone')))
      .addSubcommand((s) => s.setName('reward-add').setDescription('Give a role at a level').addIntegerOption((o) => o.setName('level').setDescription('Level').setRequired(true).setMinValue(1).setMaxValue(500))
        .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand((s) => s.setName('reward-remove').setDescription('Stop giving a role').addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand((s) => s.setName('rewards').setDescription('List level roles')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      const g = i.guildId;
      if (sub === 'give' || sub === 'set-level') {
        const user = i.options.getUser('user');
        if (user.bot) return replyFail(i, 'Bots don\'t earn XP.');
        const r = sub === 'give' ? ctx.levels.add(g, user.id, i.options.getInteger('xp')) : ctx.levels.setXp(g, user.id, totalXpFor(i.options.getInteger('level')));
        const member = await i.guild.members.fetch(user.id).catch(() => null);
        if (member) await syncRoles(ctx, member).catch(() => {});
        return replyOk(i, `${user} now has **${fmt(r.xp)} XP** (level ${levelFromXp(r.xp).level}).`);
      }
      if (sub === 'reset') {
        const user = i.options.getUser('user');
        if (!user && !i.options.getBoolean('confirm')) return replyFail(i, 'To reset **everyone**, run it again with `confirm: True`.');
        ctx.levels.reset(g, user?.id);
        return replyOk(i, user ? `Reset ${user}'s XP.` : 'Reset everyone\'s XP in this server.');
      }
      if (sub === 'reward-add') {
        const role = i.options.getRole('role');
        const problem = roleProblem(i.guild, role);
        if (problem) return replyFail(i, problem);
        ctx.levels.addReward(g, i.options.getInteger('level'), role.id);
        return replyOk(i, `${role} is given at level **${i.options.getInteger('level')}**. People already past it get it next time they earn XP.`);
      }
      if (sub === 'reward-remove') { ctx.levels.removeReward(g, i.options.getRole('role').id); return replyOk(i, 'Removed that level role.'); }
      const list = ctx.levels.rewards(g);
      const stack = ctx.store.settings(g).levels.stackRewards;
      return respond(i, { embeds: [embed(COLORS.level).setTitle('Level roles').setDescription(list.length ? list.map((r) => `Level **${r.level}** → <@&${r.role_id}>`).join('\n') : 'None yet. Add one with `/levels reward-add`.')
        .setFooter({ text: stack ? 'Members keep every role they earn' : 'Members keep only their highest role' })] }, { ephemeral: true });
    },
  },
];
