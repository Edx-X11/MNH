import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, parseDuration, ts, EPHEMERAL } from '../ui.js';
import { COLORS } from '../../theme.js';
import { profileUrl } from '../../services/vrchat.js';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const commands = [
  {
    data: new SlashCommandBuilder().setName('serverinfo').setDescription('About this server'),
    async execute(i) {
      const g = i.guild;
      const owner = await g.fetchOwner().catch(() => null);
      const e = embed(COLORS.accent).setTitle(g.name).setThumbnail(g.iconURL({ size: 256 })).addFields(
        { name: 'Owner', value: owner ? `${owner}` : '–', inline: true },
        { name: 'Members', value: g.memberCount.toLocaleString('en-GB'), inline: true },
        { name: 'Created', value: ts(g.createdTimestamp, 'D'), inline: true },
        { name: 'Channels', value: String(g.channels.cache.size), inline: true },
        { name: 'Roles', value: String(g.roles.cache.size - 1), inline: true },
        { name: 'Boosts', value: `${g.premiumSubscriptionCount || 0} (tier ${g.premiumTier})`, inline: true },
      ).setFooter({ text: 'ID ' + g.id });
      if (g.bannerURL()) e.setImage(g.bannerURL({ size: 1024 }));
      return respond(i, { embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('userinfo').setDescription('About a member').addUserOption((o) => o.setName('user').setDescription('Who')),
    async execute(i, ctx) {
      const user = i.options.getUser('user') || i.user;
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      const link = ctx.linking.link(user.id);
      const r = ctx.levels.rank(i.guildId, user.id);
      const e = embed(member?.displayColor || COLORS.accent).setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() }).setThumbnail(user.displayAvatarURL({ size: 256 })).addFields(
        { name: 'Account created', value: ts(user.createdTimestamp, 'D'), inline: true },
        { name: 'Joined', value: member ? ts(member.joinedTimestamp, 'D') : '–', inline: true },
        { name: 'Level', value: `${r.level} (${r.xp.toLocaleString('en-GB')} XP)`, inline: true },
        { name: 'VRChat', value: link ? `[${link.display_name}](${profileUrl(link.vrc_user_id)})` : 'not linked', inline: true },
      ).setFooter({ text: 'ID ' + user.id });
      if (member) e.addFields({ name: `Roles (${member.roles.cache.size - 1})`, value: member.roles.cache.filter((x) => x.id !== i.guildId).sort((a, b) => b.position - a.position).map((x) => `${x}`).slice(0, 20).join(' ') || '–' });
      return respond(i, { embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('avatar').setDescription('Someone\'s avatar, full size').addUserOption((o) => o.setName('user').setDescription('Whose')),
    guildOnly: false,
    async execute(i) {
      const user = i.options.getUser('user') || i.user;
      return respond(i, { embeds: [embed(COLORS.accent).setTitle(user.displayName || user.username).setImage(user.displayAvatarURL({ size: 1024 }))] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('remind').setDescription('Remind you about something later')
      .addStringOption((o) => o.setName('in').setDescription('When, e.g. 10m, 2h, 1d 6h').setRequired(true))
      .addStringOption((o) => o.setName('about').setDescription('What to remind you about').setRequired(true).setMaxLength(1000))
      .addBooleanOption((o) => o.setName('private').setDescription('Send it to your DMs instead of this channel')),
    guildOnly: false,
    async execute(i, ctx) {
      const ms = parseDuration(i.options.getString('in'));
      if (!ms || ms < 60000 || ms > 365 * 86400000) return replyFail(i, 'Give a time from 1 minute to 1 year, like `30m` or `2d 4h`.');
      const count = ctx.store.q('SELECT COUNT(*) AS n FROM reminders WHERE user_id = ?').get(i.user.id).n;
      if (count >= 25) return replyFail(i, 'You have 25 reminders waiting already.');
      const due = Date.now() + ms;
      const dm = i.options.getBoolean('private') || !i.inGuild();
      ctx.store.q('INSERT INTO reminders (user_id, guild_id, channel_id, text, due_at) VALUES (?, ?, ?, ?, ?)').run(i.user.id, i.guildId, dm ? null : i.channelId, i.options.getString('about'), due);
      return replyOk(i, `I'll remind you ${ts(due)} (${ts(due, 'f')})${dm ? ' in your DMs' : ' here'}.`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('privacy').setDescription('See or delete the data MNH keeps about you')
      .addSubcommand((s) => s.setName('policy').setDescription('Read the privacy policy'))
      .addSubcommand((s) => s.setName('export').setDescription('Get a copy of your data (sent privately)'))
      .addSubcommand((s) => s.setName('delete').setDescription('Delete your levels, VRChat link, birthday and reminders everywhere')),
    guildOnly: false,
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      if (sub === 'policy') {
        const url = ctx.cfg.web.enabled ? `${ctx.cfg.web.publicUrl}/privacy` : 'https://github.com/Edx-X11/MNH/blob/main/privacy-policy.md';
        return respond(i, { embeds: [embed(COLORS.accent).setTitle('MNH privacy').setURL(url).setDescription(`MNH keeps only what its features need: your Discord ID, XP per server, your VRChat link and birthday if you add them, reminders, tickets and giveaways you took part in, and moderation warnings.\n\nRead the full policy: ${url}\nQuestions: admin@etworks.xyz`)] }, { ephemeral: true });
      }
      if (sub === 'export') {
        const data = { discordUserId: i.user.id, exportedAt: new Date().toISOString(), ...ctx.store.exportUser(i.user.id) };
        const file = new AttachmentBuilder(Buffer.from(JSON.stringify(data, null, 2)), { name: 'mnh-my-data.json' });
        return respond(i, { content: 'Here\'s everything MNH has about you.', files: [file] }, { ephemeral: true });
      }
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('priv:delete').setLabel('Yes, delete my data').setStyle(ButtonStyle.Danger),
      );
      return respond(i, { embeds: [embed(COLORS.warning).setDescription('This deletes your **levels in every server**, your **VRChat link** and your **reminders**. It can\'t be undone.\nModeration warnings stay with the servers that gave them (ask those servers\' admins).')], components: [row] }, { ephemeral: true });
    },
  },
];

export const components = {
  async priv(i, ctx) {
    if (i.customId !== 'priv:delete') return;
    ctx.store.deleteUser(i.user.id);
    return i.update({ embeds: [embed(COLORS.success).setDescription('✅ Your data has been deleted.')], components: [] });
  },
};
void EPHEMERAL; void replyOk;
