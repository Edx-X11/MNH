import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, StringSelectMenuBuilder } from 'discord.js';
import { embed, respond, replyFail, ts, EPHEMERAL } from '../ui.js';
import { COLORS, statusColor } from '../../theme.js';
import { profileUrl, trustRank, VRChatError } from '../../services/vrchat.js';
import { STATUS_URL, componentIcon, humanStatus, fetchStatus } from '../../services/vrcstatus.js';
import { STEAMDB_CHART, sparkline, fmt } from '../../services/players.js';
import { syncRoles } from '../helpers.js';

const verifyRow = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('vrc:verify').setLabel('Verify').setEmoji('✅').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setLabel('Open vrchat.com').setStyle(ButtonStyle.Link).setURL('https://vrchat.com/home'),
);

function codeEmbed(user, code) {
  return embed(COLORS.vrchat).setTitle('Link your VRChat account')
    .setThumbnail(user.profilePicOverride || user.currentAvatarThumbnailImageUrl || null)
    .setDescription([
      `Found **[${user.displayName}](${profileUrl(user.id)})**. To prove it's you:`,
      `1. Copy this code: \`${code}\``,
      '2. Paste it anywhere in your **bio** on [vrchat.com/home](https://vrchat.com/home) (or in game: Social → your profile → Edit Bio) and save.',
      '3. Press **Verify** below. You can remove the code from your bio afterwards.',
      '',
      '*The code works for one hour.*',
    ].join('\n'));
}

/** Embed for status.vrchat.com plus player numbers. */
export function statusEmbed(s, players) {
  const e = embed(statusColor(s.indicator)).setTitle('VRChat status').setURL(STATUS_URL)
    .setDescription(`**${s.description}**${s.updatedAt ? ` · updated ${ts(Date.parse(s.updatedAt))}` : ''}`);
  const groups = new Map();
  for (const c of s.components) { const g = c.group || 'Services'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(`${componentIcon(c.status)} ${c.name}${c.status !== 'operational' ? ` · *${humanStatus(c.status)}*` : ''}`); }
  for (const [g, lines] of groups) e.addFields({ name: g, value: lines.join('\n').slice(0, 1024), inline: g !== 'Services' });
  for (const inc of s.incidents.slice(0, 3)) e.addFields({ name: `🚨 ${inc.name}`, value: `${humanStatus(inc.status)} · [details](${inc.url})\n${inc.update.slice(0, 300)}` });
  for (const m of s.maintenance.slice(0, 2)) e.addFields({ name: `🔧 ${m.name}`, value: `${m.scheduledFor ? ts(Date.parse(m.scheduledFor), 'f') : ''} · [details](${m.url})` });
  if (players) e.addFields({ name: 'Players', value: players, inline: false });
  return e.setFooter({ text: 'From status.vrchat.com' });
}

function playersText(ctx) {
  const last = ctx.players.latest();
  if (!last) return null;
  const p = ctx.players.peaks();
  const bits = [];
  if (last.vrchat_online != null) bits.push(`🌐 **${fmt(last.vrchat_online)}** online in VRChat (24 h peak ${fmt(p.online.day?.v)})`);
  if (last.steam != null) bits.push(`🎮 **${fmt(last.steam)}** playing on Steam (24 h peak ${fmt(p.steam.day?.v)}) · [SteamDB chart](${STEAMDB_CHART})`);
  return bits.join('\n') || null;
}

async function profileEmbed(ctx, discordUser, link) {
  const u = await ctx.vrchat.getUser(link.vrc_user_id).catch(() => null);
  const e = embed(COLORS.vrchat).setAuthor({ name: discordUser.displayName || discordUser.username, iconURL: discordUser.displayAvatarURL() })
    .setTitle(u?.displayName || link.display_name).setURL(profileUrl(link.vrc_user_id))
    .setFooter({ text: 'Linked' }).setTimestamp(link.verified_at);
  if (u) {
    e.setThumbnail(u.profilePicOverride || u.currentAvatarThumbnailImageUrl || null)
      .addFields({ name: 'Trust rank', value: trustRank(u.tags), inline: true });
    if (u.pronouns) e.addFields({ name: 'Pronouns', value: u.pronouns.slice(0, 60), inline: true });
    if (u.statusDescription) e.addFields({ name: 'Status', value: u.statusDescription.slice(0, 200), inline: true });
    if (u.bio) e.setDescription(u.bio.slice(0, 600));
    if (u.date_joined) e.addFields({ name: 'Joined VRChat', value: u.date_joined, inline: true });
  }
  return e;
}

async function finishVerify(i, ctx) {
  try {
    const u = await ctx.linking.verify(i.user.id);
    let roleNote = '';
    if (i.inGuild()) {
      const member = await i.guild.members.fetch(i.user.id).catch(() => null);
      if (member) await syncRoles(ctx, member).catch(() => { roleNote = ' (I couldn\'t give you the verified role: ask an admin to check my role position.)'; });
    }
    return respond(i, { embeds: [embed(COLORS.success).setDescription(`✅ Linked to **[${u.displayName}](${profileUrl(u.id)})**. You can remove the code from your bio now.${roleNote}`)], components: [] }, { ephemeral: true });
  } catch (e) {
    if (e instanceof VRChatError) return respond(i, { embeds: [embed(COLORS.warning).setDescription('⚠️ ' + e.message)], components: e.code === 'no-code' ? [verifyRow()] : [] }, { ephemeral: true });
    throw e;
  }
}

export const commands = [
  {
    data: new SlashCommandBuilder().setName('vrchat').setDescription('VRChat: link your account, profiles, status and players')
      .addSubcommand((s) => s.setName('link').setDescription('Link your VRChat account to Discord')
        .addStringOption((o) => o.setName('account').setDescription('Your VRChat profile link (vrchat.com/home/user/usr_...) or display name').setRequired(true).setMaxLength(200)))
      .addSubcommand((s) => s.setName('verify').setDescription('Check the code in your VRChat bio and finish linking'))
      .addSubcommand((s) => s.setName('unlink').setDescription('Unlink your VRChat account'))
      .addSubcommand((s) => s.setName('profile').setDescription('Show a linked VRChat profile').addUserOption((o) => o.setName('user').setDescription('Whose (default: you)')))
      .addSubcommand((s) => s.setName('status').setDescription('Is VRChat working? (status.vrchat.com)'))
      .addSubcommand((s) => s.setName('players').setDescription('How many people are in VRChat, with peaks and a chart')),
    guildOnly: false,
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      if (sub === 'link') {
        if (!ctx.vrchat.configured) return replyFail(i, 'VRChat linking isn\'t set up on this bot yet (the bot owner needs to add a VRChat account).');
        const current = ctx.linking.link(i.user.id);
        await i.deferReply({ flags: EPHEMERAL });
        try {
          const r = await ctx.linking.start(i.user.id, i.options.getString('account'));
          if (r.choices) {
            const menu = new StringSelectMenuBuilder().setCustomId('vrc:pick').setPlaceholder('Which one is you?')
              .addOptions(r.choices.map((c) => ({ label: c.displayName.slice(0, 100), value: c.id, description: c.id })));
            return i.editReply({ embeds: [embed(COLORS.vrchat).setDescription('Several VRChat accounts have that name. Pick yours (or use your profile link instead):')], components: [new ActionRowBuilder().addComponents(menu)] });
          }
          const note = current ? `\n\n*You're linked to **${current.display_name}** now; verifying switches to this account.*` : '';
          return i.editReply({ embeds: [codeEmbed(r.user, r.code).setFooter({ text: note ? 'Switching accounts' : 'Step 1 of 2' })], components: [verifyRow()], content: note || undefined });
        } catch (e) {
          if (e instanceof VRChatError) return i.editReply({ embeds: [embed(COLORS.warning).setDescription('⚠️ ' + e.message)] });
          throw e;
        }
      }
      if (sub === 'verify') { await i.deferReply({ flags: EPHEMERAL }); return finishVerify(i, ctx); }
      if (sub === 'unlink') {
        const had = ctx.linking.unlink(i.user.id);
        if (had && i.inGuild()) {
          const roleId = ctx.store.settings(i.guildId).vrchat.verifiedRoleId;
          if (roleId) await i.member.roles.remove(roleId, 'VRChat unlinked').catch(() => {});
        }
        return respond(i, { embeds: [embed(COLORS.success).setDescription(had ? `✅ Unlinked **${had.display_name}**.` : 'You had no VRChat account linked.')] }, { ephemeral: true });
      }
      if (sub === 'profile') {
        const user = i.options.getUser('user') || i.user;
        const link = ctx.linking.link(user.id);
        if (!link) return replyFail(i, user.id === i.user.id ? 'You haven\'t linked VRChat yet: use `/vrchat link`.' : `${user} hasn't linked a VRChat account.`);
        await i.deferReply();
        return i.editReply({ embeds: [await profileEmbed(ctx, user, link)] });
      }
      if (sub === 'status') {
        await i.deferReply();
        const s = ctx.status.current || (ctx.status.current = await fetchStatus());
        return i.editReply({ embeds: [statusEmbed(s, playersText(ctx))] });
      }
      // players
      const last = ctx.players.latest();
      if (!last) return replyFail(i, 'No numbers yet: MNH samples every 5 minutes, try again shortly.');
      const p = ctx.players.peaks();
      const day = ctx.players.series(86400000, 24, 'steam');
      const dayOnline = ctx.players.series(86400000, 24, 'vrchat_online');
      const e = embed(COLORS.vrchat).setTitle('VRChat players').setURL(STEAMDB_CHART);
      if (last.vrchat_online != null) e.addFields({ name: '🌐 Online in VRChat (all platforms)', value: `**${fmt(last.vrchat_online)}** now\nPeaks: 24 h ${fmt(p.online.day?.v)} · 7 d ${fmt(p.online.week?.v)} · ever ${fmt(p.online.all?.v)}\n\`${sparkline(dayOnline)}\` last 24 h` });
      if (last.steam != null) e.addFields({ name: '🎮 Playing on Steam', value: `**${fmt(last.steam)}** now\nPeaks: 24 h ${fmt(p.steam.day?.v)} · 7 d ${fmt(p.steam.week?.v)} · ever ${fmt(p.steam.all?.v)}\n\`${sparkline(day)}\` last 24 h` });
      e.setFooter({ text: '"Ever" means since MNH started counting. Full history: SteamDB.' }).setTimestamp(last.ts);
      if (ctx.cfg.web.enabled) e.setDescription(`Charts: ${ctx.cfg.web.publicUrl}/status`);
      return respond(i, { embeds: [e] });
    },
  },
];

export const components = {
  async vrc(i, ctx) {
    if (i.customId === 'vrc:verify') { await i.deferUpdate(); return finishVerify(i, ctx); }
    if (i.customId === 'vrc:pick') {
      await i.deferUpdate();
      try {
        const r = await ctx.linking.start(i.user.id, i.values[0]);
        return i.editReply({ embeds: [codeEmbed(r.user, r.code)], components: [verifyRow()] });
      } catch (e) {
        if (e instanceof VRChatError) return i.editReply({ embeds: [embed(COLORS.warning).setDescription('⚠️ ' + e.message)], components: [] });
        throw e;
      }
    }
  },
};
