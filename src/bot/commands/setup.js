import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, roleProblem } from '../ui.js';
import { COLORS } from '../../theme.js';
import { fillTemplate } from '../../core/template.js';
import { vars } from '../helpers.js';
import { youtubeAllowed } from '../../services/music/sources.js';
import { parseGroupRef } from '../../services/groupinstances.js';
import { validTimezone } from '../../core/birthdays.js';
import { ticketPanel, makeTicketCategory } from './community.js';

const TEXT = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const placeholders = 'Placeholders: `{user}` `{username}` `{displayname}` `{server}` `{count}` `{countth}`';

/** Checks a group link or code against VRChat. Returns { id, name } or { problem }. */
async function findGroupFor(ctx, text) {
  const ref = parseGroupRef(text);
  if (!ref) return { problem: 'That isn\'t a VRChat group link, code (like `RBI.1836`) or `grp_` ID.' };
  if (!ctx.vrchat.configured) return { problem: 'VRChat isn\'t set up on this bot, so it can\'t read group instances.' };
  try {
    const g = await ctx.vrchat.findGroup(ref);
    if (!g?.id) return { problem: 'VRChat doesn\'t know that group. Check the link or code.' };
    return { id: g.id, name: String(g.name || '').slice(0, 80) || null };
  } catch (e) { return { problem: e.message || 'VRChat didn\'t answer. Try again in a minute.' }; }
}
const found403Hint = (n) => (n.groupId ? '\nMNH\'s VRChat account must be a **member of the group** to see its instances. If the list says it can\'t, invite it in VRChat.' : '');

/** A text channel MNH can post in, or a forum where it can start a post. */
function canPostOrStart(guild, channel) {
  if (channel.type !== ChannelType.GuildForum) return canPost(guild, channel);
  const p = channel.permissionsFor(guild.members.me);
  return p?.has(PermissionFlagsBits.ViewChannel) && p.has(PermissionFlagsBits.SendMessages) && p.has(PermissionFlagsBits.EmbedLinks);
}

function canPost(guild, channel) {
  const p = channel.permissionsFor(guild.members.me);
  return p?.has(PermissionFlagsBits.ViewChannel) && p.has(PermissionFlagsBits.SendMessages) && p.has(PermissionFlagsBits.EmbedLinks);
}

export const commands = [
  {
    data: new SlashCommandBuilder().setName('setup').setDescription('Set MNH up for this server')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand((s) => s.setName('welcome').setDescription('Welcome new members')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off'))
        .addChannelOption((o) => o.setName('channel').setDescription('Where to welcome them').addChannelTypes(...TEXT))
        .addStringOption((o) => o.setName('message').setDescription('Welcome text (placeholders like {user} {server} {count})').setMaxLength(1500))
        .addStringOption((o) => o.setName('dm').setDescription('Also send this as a DM ("off" to stop)').setMaxLength(1500))
        .addBooleanOption((o) => o.setName('test').setDescription('Send a test welcome for yourself')))
      .addSubcommand((s) => s.setName('goodbye').setDescription('Say goodbye when members leave')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off'))
        .addChannelOption((o) => o.setName('channel').setDescription('Where').addChannelTypes(...TEXT))
        .addStringOption((o) => o.setName('message').setDescription('Goodbye text').setMaxLength(1500)))
      .addSubcommand((s) => s.setName('logs').setDescription('Log joins, leaves, deleted messages and moderation')
        .addChannelOption((o) => o.setName('channel').setDescription('Log channel (leave empty to turn logs off)').addChannelTypes(...TEXT)))
      .addSubcommand((s) => s.setName('levels').setDescription('Levels and XP')
        .addBooleanOption((o) => o.setName('enabled').setDescription('Earn XP in this server'))
        .addChannelOption((o) => o.setName('announce').setDescription('Where level-ups are posted (default: the same channel)').addChannelTypes(...TEXT))
        .addBooleanOption((o) => o.setName('quiet').setDescription('Don\'t post level-ups at all'))
        .addStringOption((o) => o.setName('message').setDescription('Level-up text ({user} {level})').setMaxLength(500))
        .addIntegerOption((o) => o.setName('voice-xp').setDescription('XP per minute in voice (0 = none)').setMinValue(0).setMaxValue(50))
        .addIntegerOption((o) => o.setName('cooldown').setDescription('Seconds between XP from messages').setMinValue(0).setMaxValue(3600))
        .addBooleanOption((o) => o.setName('keep-all-rewards').setDescription('Keep every level role earned (off: only the highest)'))
        .addChannelOption((o) => o.setName('ignore').setDescription('Toggle a channel that gives no XP').addChannelTypes(...TEXT, ChannelType.GuildVoice)))
      .addSubcommand((s) => s.setName('vrchat').setDescription('VRChat features')
        .addRoleOption((o) => o.setName('verified-role').setDescription('Role for members who linked VRChat'))
        .addChannelOption((o) => o.setName('status-alerts').setDescription('Post VRChat outages and fixes here').addChannelTypes(...TEXT))
        .addBooleanOption((o) => o.setName('alerts-off').setDescription('Stop status alerts'))
        .addStringOption((o) => o.setName('group').setDescription('Your VRChat group: its link, code (like RBI.1836) or grp_ ID').setMaxLength(120))
        .addChannelOption((o) => o.setName('instances').setDescription('Keep a live list of the group\'s open instances here').addChannelTypes(...TEXT, ChannelType.GuildForum))
        .addBooleanOption((o) => o.setName('instances-off').setDescription('Stop the live instances list')))
      .addSubcommand((s) => s.setName('music').setDescription('Music')
        .addBooleanOption((o) => o.setName('youtube').setDescription('Allow YouTube in this server (if the bot owner has it on)'))
        .addRoleOption((o) => o.setName('dj-role').setDescription('Only this role (and admins) can skip, stop and change the queue')))
      .addSubcommand((s) => s.setName('birthdays').setDescription('Birthday role and messages (makes the role for you)')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off'))
        .addChannelOption((o) => o.setName('channel').setDescription('Where to wish happy birthday (default: here)').addChannelTypes(...TEXT))
        .addRoleOption((o) => o.setName('role').setDescription('Role for the day (default: MNH makes a 🎂 Birthday role)'))
        .addStringOption((o) => o.setName('timezone').setDescription('When the day starts, like Europe/London or America/New_York').setMaxLength(64))
        .addStringOption((o) => o.setName('message').setDescription('The message ({user} {displayname} {server})').setMaxLength(500)))
      .addSubcommand((s) => s.setName('tickets').setDescription('Private support tickets (makes the category and posts the button)')
        .addRoleOption((o) => o.setName('staff-role').setDescription('Who answers tickets'))
        .addChannelOption((o) => o.setName('panel-channel').setDescription('Where to post the Open a ticket button (default: here)').addChannelTypes(...TEXT)))
      .addSubcommand((s) => s.setName('show').setDescription('Show this server\'s MNH settings')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      const g = i.guildId;
      const S = ctx.store;
      const channel = (n) => i.options.getChannel(n);
      if (sub === 'welcome' || sub === 'goodbye') {
        const patch = {};
        const ch = channel('channel');
        if (ch) { if (!canPost(i.guild, ch)) return replyFail(i, `I can't post in ${ch}: give me View Channel, Send Messages and Embed Links there.`); patch.channelId = ch.id; }
        const en = i.options.getBoolean('enabled'); if (en != null) patch.enabled = en;
        const msg = i.options.getString('message'); if (msg) patch.message = msg;
        if (sub === 'welcome') { const dm = i.options.getString('dm'); if (dm != null) { const off = /^\s*(off|none|stop)?\s*$/i.test(dm); patch.dmMessage = off ? '' : dm; patch.dm = !off; } }
        if (patch.channelId && en == null && !S.settings(g)[sub].enabled) patch.enabled = true;
        const now = S.updateSettings(g, sub, patch);
        if (sub === 'welcome' && i.options.getBoolean('test')) {
          const preview = embed(COLORS.welcome).setTitle(`Welcome, ${i.member.displayName}!`).setDescription(fillTemplate(now.message, vars(i.member))).setThumbnail(i.user.displayAvatarURL());
          return respond(i, { content: '**Preview:**', embeds: [preview] }, { ephemeral: true });
        }
        if (now.enabled && !now.channelId) return replyFail(i, `Turned on, but pick a channel: \`/setup ${sub} channel:\``);
        return replyOk(i, `${sub === 'welcome' ? 'Welcome' : 'Goodbye'} messages are **${now.enabled ? 'on' : 'off'}**${now.channelId ? ` in <#${now.channelId}>` : ''}.\n> ${now.message}\n${placeholders}`);
      }
      if (sub === 'logs') {
        const ch = channel('channel');
        if (ch && !canPost(i.guild, ch)) return replyFail(i, `I can't post in ${ch}.`);
        S.updateSettings(g, 'logs', { channelId: ch?.id || null });
        return replyOk(i, ch ? `Logging to ${ch}.${ctx.cfg.logMessageContent ? '' : ' (Message text in delete/edit logs is off: the bot owner can turn on LOG_MESSAGE_CONTENT.)'}` : 'Logs are off.');
      }
      if (sub === 'levels') {
        const cur = S.settings(g).levels;
        const patch = {};
        const en = i.options.getBoolean('enabled'); if (en != null) patch.enabled = en;
        const ann = channel('announce'); if (ann) patch.channelId = ann.id;
        const quiet = i.options.getBoolean('quiet'); if (quiet != null) patch.channelId = quiet ? 'off' : (ann?.id || null);
        const msg = i.options.getString('message'); if (msg) patch.message = msg;
        const vx = i.options.getInteger('voice-xp'); if (vx != null) patch.voiceXpPerMinute = vx;
        const cd = i.options.getInteger('cooldown'); if (cd != null) patch.cooldownSec = cd;
        const keep = i.options.getBoolean('keep-all-rewards'); if (keep != null) patch.stackRewards = keep;
        const ign = channel('ignore');
        if (ign) patch.ignoredChannels = cur.ignoredChannels.includes(ign.id) ? cur.ignoredChannels.filter((c) => c !== ign.id) : [...cur.ignoredChannels, ign.id];
        const n = S.updateSettings(g, 'levels', patch);
        return replyOk(i, [
          `Levels are **${n.enabled ? 'on' : 'off'}**.`,
          `Level-ups: ${n.channelId === 'off' ? 'not posted' : n.channelId ? `<#${n.channelId}>` : 'in the channel where it happened'}`,
          `XP: ${n.xpMin}–${n.xpMax} per message, every ${n.cooldownSec}s · ${n.voiceXpPerMinute}/min in voice (with someone else, not deafened)`,
          n.ignoredChannels.length ? `No XP in: ${n.ignoredChannels.map((c) => `<#${c}>`).join(' ')}` : '',
        ].filter(Boolean).join('\n'));
      }
      if (sub === 'vrchat') {
        const patch = {};
        const role = i.options.getRole('verified-role');
        if (role) { const p = roleProblem(i.guild, role); if (p) return replyFail(i, p); patch.verifiedRoleId = role.id; }
        const ch = channel('status-alerts'); if (ch) { if (!canPost(i.guild, ch)) return replyFail(i, `I can't post in ${ch}.`); patch.statusChannelId = ch.id; }
        if (i.options.getBoolean('alerts-off')) patch.statusChannelId = null;
        const groupText = i.options.getString('group');
        if (groupText) {
          await i.deferReply({ flags: 64 }); // VRChat can take a few seconds
          const found = await findGroupFor(ctx, groupText);
          if (found.problem) return replyFail(i, found.problem);
          patch.groupId = found.id; patch.groupName = found.name;
        }
        const inst = channel('instances');
        if (inst) { if (!canPostOrStart(i.guild, inst)) return replyFail(i, `I can't post in ${inst}: give me View Channel, Send Messages and Embed Links there.`); patch.instancesChannelId = inst.id; }
        if (i.options.getBoolean('instances-off')) patch.instancesChannelId = null;
        const n = S.updateSettings(g, 'vrchat', patch);
        const live = n.groupId && n.instancesChannelId ? `<#${n.instancesChannelId}> (${n.groupName || 'your group'}, updated every 3 minutes)` : n.instancesChannelId ? 'pick a group with `group:`' : 'off';
        return replyOk(i, `Verified role: ${n.verifiedRoleId ? `<@&${n.verifiedRoleId}>` : 'none'}\nStatus alerts: ${n.statusChannelId ? `<#${n.statusChannelId}>` : 'off'}\nLive group instances: ${live}${groupText ? found403Hint(n) : ''}`);
      }
      if (sub === 'music') {
        const patch = {};
        const yt = i.options.getBoolean('youtube'); if (yt != null) patch.youtube = yt;
        const dj = i.options.getRole('dj-role'); if (dj) patch.djRoleId = dj.id;
        const n = S.updateSettings(g, 'music', patch);
        const on = youtubeAllowed(ctx.cfg.music.youtube, n.youtube);
        return replyOk(i, `YouTube: **${on ? 'allowed' : 'off'}**${!ctx.cfg.music.youtube ? ' (the bot owner has it off for every server)' : ''}\nDJ role: ${n.djRoleId ? `<@&${n.djRoleId}>` : 'anyone can control music'}`);
      }
      if (sub === 'birthdays') {
        const cur = S.settings(g).birthdays;
        const patch = {};
        const en = i.options.getBoolean('enabled'); patch.enabled = en ?? true;
        const ch = channel('channel') || (cur.channelId ? null : i.channel);
        if (ch) { if (!canPost(i.guild, ch)) return replyFail(i, `I can't post in ${ch}: give me View Channel, Send Messages and Embed Links there.`); patch.channelId = ch.id; }
        const tz = i.options.getString('timezone');
        if (tz) { if (!validTimezone(tz)) return replyFail(i, `\`${tz}\` isn't a time zone I know. Try \`Europe/London\` or \`America/New_York\`.`); patch.timezone = tz; }
        const msg = i.options.getString('message'); if (msg) patch.message = msg;
        let role = i.options.getRole('role');
        let made = false;
        if (!role && patch.enabled && !(cur.roleId && i.guild.roles.cache.has(cur.roleId))) {
          if (!i.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) return replyFail(i, 'I need **Manage Roles** to make the Birthday role.');
          role = await i.guild.roles.create({ name: '🎂 Birthday', color: 0xF0A6C1, hoist: true, mentionable: false, reason: 'MNH birthdays' });
          await role.setPosition(Math.max(1, i.guild.members.me.roles.highest.position - 1)).catch(() => {});
          made = true;
        }
        if (role) { const p = roleProblem(i.guild, role); if (p) return replyFail(i, p); patch.roleId = role.id; }
        const n = S.updateSettings(g, 'birthdays', patch);
        return replyOk(i, [
          `Birthdays are **${n.enabled ? 'on' : 'off'}**.`,
          `Role for the day: ${n.roleId ? `<@&${n.roleId}>${made ? ' (made just now, shown separately in the member list)' : ''}` : 'none'}`,
          `Wishes go to: ${n.channelId ? `<#${n.channelId}>` : 'nowhere'} · Days start at midnight in **${n.timezone}**`,
          `> ${n.message}`,
          'Members add theirs with `/birthday set`. The role comes off the next day.',
        ].join('\n'));
      }
      if (sub === 'tickets') {
        const cur = S.settings(g).tickets;
        const staff = i.options.getRole('staff-role');
        const panelCh = channel('panel-channel') || i.channel;
        if (!canPost(i.guild, panelCh)) return replyFail(i, `I can't post in ${panelCh}.`);
        if (!i.guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) return replyFail(i, 'I need **Manage Channels** to make ticket channels.');
        const patch = {};
        if (staff) patch.staffRoleId = staff.id;
        const staffId = staff?.id || cur.staffRoleId;
        let category = cur.categoryId && i.guild.channels.cache.get(cur.categoryId);
        if (!category) { category = await makeTicketCategory(i.guild, staffId); patch.categoryId = category.id; }
        else if (staff) await category.permissionOverwrites.edit(staff.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, EmbedLinks: true }).catch(() => {});
        S.updateSettings(g, 'tickets', patch);
        await panelCh.send(ticketPanel());
        return replyOk(i, `Tickets are ready. New tickets go in **${category.name}**, seen only by the person who opened it${staffId ? `, <@&${staffId}>` : ''} and admins.\nThe **Open a ticket** button is in ${panelCh}. Openings and closings are logged in your log channel.`);
      }
      // show
      const s = S.settings(g);
      const auto = S.q('SELECT role_id, target FROM auto_roles WHERE guild_id = ?').all(g);
      const rr = S.q('SELECT COUNT(DISTINCT message_id) AS n FROM reaction_roles WHERE guild_id = ?').get(g).n;
      const chan = (id) => (id ? `<#${id}>` : '–');
      const e = embed(COLORS.accent).setTitle(`MNH settings · ${i.guild.name}`).addFields(
        { name: 'Welcome', value: `${s.welcome.enabled ? 'On' : 'Off'} · ${chan(s.welcome.channelId)}${s.welcome.dm ? ' · + DM' : ''}`, inline: true },
        { name: 'Goodbye', value: `${s.goodbye.enabled ? 'On' : 'Off'} · ${chan(s.goodbye.channelId)}`, inline: true },
        { name: 'Logs', value: chan(s.logs.channelId), inline: true },
        { name: 'Levels', value: `${s.levels.enabled ? 'On' : 'Off'} · ${s.levels.channelId === 'off' ? 'quiet' : chan(s.levels.channelId)}`, inline: true },
        { name: 'VRChat', value: `Role ${s.vrchat.verifiedRoleId ? `<@&${s.vrchat.verifiedRoleId}>` : '–'} · alerts ${chan(s.vrchat.statusChannelId)} · instances ${s.vrchat.groupId && s.vrchat.instancesChannelId ? chan(s.vrchat.instancesChannelId) : '–'}`, inline: true },
        { name: 'Music', value: `YouTube ${youtubeAllowed(ctx.cfg.music.youtube, s.music.youtube) ? 'on' : 'off'} · DJ ${s.music.djRoleId ? `<@&${s.music.djRoleId}>` : '–'}`, inline: true },
        { name: 'Birthdays', value: `${s.birthdays.enabled ? 'On' : 'Off'} · ${s.birthdays.roleId ? `<@&${s.birthdays.roleId}>` : 'no role'} · ${chan(s.birthdays.channelId)}`, inline: true },
        { name: 'Tickets', value: s.tickets.categoryId ? `On · staff ${s.tickets.staffRoleId ? `<@&${s.tickets.staffRoleId}>` : '–'}` : 'Off', inline: true },
        { name: 'Auto roles', value: auto.length ? auto.map((a) => `<@&${a.role_id}> (${a.target})`).join(' ') : '–', inline: true },
        { name: 'Reaction role messages', value: String(rr), inline: true },
      );
      return respond(i, { embeds: [e] }, { ephemeral: true });
    },
  },
];
