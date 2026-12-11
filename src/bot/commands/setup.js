import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, roleProblem } from '../ui.js';
import { COLORS } from '../../theme.js';
import { fillTemplate } from '../../core/template.js';
import { vars } from '../helpers.js';
import { youtubeAllowed } from '../../services/music/sources.js';

const TEXT = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const placeholders = 'Placeholders: `{user}` `{username}` `{displayname}` `{server}` `{count}` `{countth}`';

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
        .addBooleanOption((o) => o.setName('alerts-off').setDescription('Stop status alerts')))
      .addSubcommand((s) => s.setName('music').setDescription('Music')
        .addBooleanOption((o) => o.setName('youtube').setDescription('Allow YouTube in this server (if the bot owner has it on)'))
        .addRoleOption((o) => o.setName('dj-role').setDescription('Only this role (and admins) can skip, stop and change the queue')))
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
        const n = S.updateSettings(g, 'vrchat', patch);
        return replyOk(i, `Verified role: ${n.verifiedRoleId ? `<@&${n.verifiedRoleId}>` : 'none'}\nStatus alerts: ${n.statusChannelId ? `<#${n.statusChannelId}>` : 'off'}`);
      }
      if (sub === 'music') {
        const patch = {};
        const yt = i.options.getBoolean('youtube'); if (yt != null) patch.youtube = yt;
        const dj = i.options.getRole('dj-role'); if (dj) patch.djRoleId = dj.id;
        const n = S.updateSettings(g, 'music', patch);
        const on = youtubeAllowed(ctx.cfg.music.youtube, n.youtube);
        return replyOk(i, `YouTube: **${on ? 'allowed' : 'off'}**${!ctx.cfg.music.youtube ? ' (the bot owner has it off for every server)' : ''}\nDJ role: ${n.djRoleId ? `<@&${n.djRoleId}>` : 'anyone can control music'}`);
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
        { name: 'VRChat', value: `Role ${s.vrchat.verifiedRoleId ? `<@&${s.vrchat.verifiedRoleId}>` : '–'} · alerts ${chan(s.vrchat.statusChannelId)}`, inline: true },
        { name: 'Music', value: `YouTube ${youtubeAllowed(ctx.cfg.music.youtube, s.music.youtube) ? 'on' : 'off'} · DJ ${s.music.djRoleId ? `<@&${s.music.djRoleId}>` : '–'}`, inline: true },
        { name: 'Auto roles', value: auto.length ? auto.map((a) => `<@&${a.role_id}> (${a.target})`).join(' ') : '–', inline: true },
        { name: 'Reaction role messages', value: String(rr), inline: true },
      );
      return respond(i, { embeds: [e] }, { ephemeral: true });
    },
  },
];
