// The Discord side of MNH: the client, its events and the background jobs.
import {
  ActivityType, Client, Events, GatewayIntentBits, Partials, PermissionFlagsBits,
} from 'discord.js';
import { byName, COMPONENTS } from './commands/index.js';
import { respond, fail, embed, replyFail } from './ui.js';
import { fillTemplate } from '../core/template.js';
import { vars, giveAutoRoles, welcome, syncRoles, levelUp, modLog } from './helpers.js';
import { reactionKey } from '../core/emoji.js';
import { COLORS } from '../theme.js';
import { logger } from '../log.js';
import { fetchStatus, diffStatus, componentIcon, humanStatus } from '../services/vrcstatus.js';
import { steamPlayers } from '../services/players.js';
import { nowPlayingMessage } from './commands/music.js';
import { statusEmbed } from './commands/vrchat.js';
import { updateInstancePost, forgetInstancePost } from './instances.js';
import { runBirthdays } from './birthdayjob.js';
import { finishGiveaway } from './commands/community.js';

const log = logger('bot');

export function createBot(ctx) {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildModeration,
      ...(ctx.cfg.logMessageContent ? [GatewayIntentBits.MessageContent] : []),
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User, Partials.GuildMember],
    presence: { activities: [{ name: 'the multiverse', type: ActivityType.Competing }], status: 'online' },
    allowedMentions: { parse: ['users'], repliedUser: false },
  });
  ctx.client = client;
  const commands = byName();
  ctx.music.onNowPlaying = (gm, track) => gm.textChannel?.send(nowPlayingMessage(gm, track)).catch(() => {});

  client.once(Events.ClientReady, (c) => {
    log.info(`Logged in as ${c.user.tag}, in ${c.guilds.cache.size} server(s).`);
    c.user.setPresence({ activities: [{ name: 'the multiverse', type: ActivityType.Competing }], status: 'online' });
    startJobs(ctx);
  });

  // ---------------------------------------------------------------- interactions
  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (i.isChatInputCommand()) {
        const cmd = commands.get(i.commandName);
        if (!cmd) return;
        if (cmd.guildOnly !== false && !i.inGuild()) return replyFail(i, 'This command works in a server.');
        await cmd.execute(i, ctx);
      } else if (i.isAutocomplete()) {
        const cmd = commands.get(i.commandName);
        if (cmd?.autocomplete) await cmd.autocomplete(i, ctx).catch(() => i.respond([]).catch(() => {}));
      } else if (i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) {
        const [prefix] = i.customId.split(':');
        const handler = COMPONENTS[prefix];
        if (handler) await handler(i, ctx);
      }
    } catch (e) {
      log.error(`Interaction ${i.commandName || i.customId} failed`, e);
      if (i.isRepliable()) await respond(i, { embeds: [fail(e.userMessage || e.message || 'Something went wrong.')] }, { ephemeral: true }).catch(() => {});
    }
  });

  // ---------------------------------------------------------------- levels from chat
  client.on(Events.MessageCreate, async (m) => {
    if (!m.inGuild() || m.author.bot || m.system || m.webhookId) return;
    const s = ctx.store.settings(m.guildId).levels;
    if (!s.enabled || s.ignoredChannels.includes(m.channelId)) return;
    const r = ctx.levels.onMessage(m.guildId, m.author.id, Date.now(), s);
    if (!r) return;
    if (r.after > r.before) await levelUp(ctx, m.member, r.after, m.channel).catch((e) => log.warn('level up', e));
    // catches up level roles added after someone had already passed that level (at most once a minute per person)
    else if (ctx.levels.rewards(m.guildId).length) await syncRoles(ctx, m.member).catch(() => {});
  });

  // ---------------------------------------------------------------- members
  client.on(Events.GuildMemberAdd, async (member) => {
    await giveAutoRoles(ctx, member).catch((e) => log.warn('auto roles', e));
    await welcome(ctx, member).catch((e) => log.warn('welcome', e));
    // returning member: give back their level and VRChat roles
    await syncRoles(ctx, member).catch(() => {});
    modLog(ctx, member.guild, embed(COLORS.success).setAuthor({ name: 'Member joined', iconURL: member.user.displayAvatarURL() })
      .setDescription(`${member} · ${member.user.tag}\nAccount created <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`).setFooter({ text: 'ID ' + member.id }));
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    const g = ctx.store.settings(member.guild.id).goodbye;
    if (g.enabled && g.channelId) {
      const ch = member.guild.channels.cache.get(g.channelId);
      ch?.send({ embeds: [embed(COLORS.warning).setDescription(fillTemplate(g.message, vars(member)))], allowedMentions: { parse: [] } }).catch(() => {});
    }
    modLog(ctx, member.guild, embed(COLORS.warning).setAuthor({ name: 'Member left', iconURL: member.user?.displayAvatarURL() })
      .setDescription(`${member.user?.tag ?? member.id}`).setFooter({ text: 'ID ' + member.id }));
  });

  // ---------------------------------------------------------------- reaction roles
  const reaction = (add) => async (r, user) => {
    if (user.bot) return;
    try {
      if (r.partial) await r.fetch();
      const row = ctx.store.q('SELECT * FROM reaction_roles WHERE message_id = ? AND emoji = ?').get(r.message.id, reactionKey(r.emoji));
      if (!row || !r.message.guild) return;
      const member = await r.message.guild.members.fetch(user.id);
      if (add) {
        if (row.mode === 'unique') {
          const others = ctx.store.q('SELECT role_id, emoji FROM reaction_roles WHERE message_id = ? AND emoji != ?').all(r.message.id, row.emoji);
          await member.roles.remove(others.map((o) => o.role_id).filter((id) => member.roles.cache.has(id)), 'Reaction role (pick one)').catch(() => {});
          for (const o of others) r.message.reactions.cache.find((x) => reactionKey(x.emoji) === o.emoji)?.users.remove(user.id).catch(() => {});
        }
        await member.roles.add(row.role_id, 'Reaction role');
      } else if (row.mode !== 'add') {
        await member.roles.remove(row.role_id, 'Reaction role removed');
      }
    } catch (e) { log.warn('reaction role', e); }
  };
  client.on(Events.MessageReactionAdd, reaction(true));
  client.on(Events.MessageReactionRemove, reaction(false));

  // ---------------------------------------------------------------- logs
  client.on(Events.MessageDelete, (m) => {
    if (!m.guild || m.author?.bot) return;
    modLog(ctx, m.guild, embed(COLORS.error).setAuthor({ name: 'Message deleted' })
      .setDescription(`${m.author ? `By ${m.author}` : 'Author unknown'} in <#${m.channelId}>\n${m.content ? '>>> ' + m.content.slice(0, 1500) : '*(content not available)*'}`)
      .setFooter({ text: 'Message ID ' + m.id }));
  });
  client.on(Events.MessageUpdate, (a, b) => {
    if (!b.guild || b.author?.bot || a.content === b.content || !ctx.cfg.logMessageContent) return;
    modLog(ctx, b.guild, embed(COLORS.info).setAuthor({ name: 'Message edited' })
      .setDescription(`By ${b.author} in <#${b.channelId}> · [jump](${b.url})`)
      .addFields({ name: 'Before', value: (a.content || '*(unknown)*').slice(0, 1000) }, { name: 'After', value: (b.content || '*(empty)*').slice(0, 1000) }));
  });
  client.on(Events.GuildBanAdd, (ban) => modLog(ctx, ban.guild, embed(COLORS.danger).setAuthor({ name: 'Member banned' }).setDescription(`${ban.user.tag}${ban.reason ? '\nReason: ' + ban.reason : ''}`)));

  // ---------------------------------------------------------------- voice: music bookkeeping
  client.on(Events.VoiceStateUpdate, (oldS, newS) => {
    const gm = ctx.music.peek(newS.guild.id);
    if (gm) {
      if (newS.id === client.user.id && !newS.channelId) gm.destroy();
      else gm.checkAlone();
    }
  });

  client.on(Events.GuildDelete, (g) => { ctx.store.forgetGuild(g.id); forgetInstancePost(ctx.store, g.id); log.info(`Left server ${g.id}; its data was removed.`); });
  return client;
}

// ------------------------------------------------------------------ background jobs

function startJobs(ctx) {
  const every = (ms, fn, first = 5000) => { setTimeout(() => { fn().catch((e) => log.warn('job', e)); setInterval(() => fn().catch((e) => log.warn('job', e)), ms); }, first); };

  // Voice XP: everyone talking with at least one other person gets XP each minute
  every(60000, async () => {
    for (const guild of ctx.client.guilds.cache.values()) {
      const s = ctx.store.settings(guild.id).levels;
      if (!s.enabled || !s.voiceXpPerMinute) continue;
      for (const ch of guild.channels.cache.filter((c) => c.isVoiceBased()).values()) {
        if (guild.afkChannelId === ch.id || s.ignoredChannels.includes(ch.id)) continue;
        const people = ch.members.filter((m) => !m.user.bot && !m.voice.selfDeaf && !m.voice.serverDeaf);
        if (people.size < 2) continue;
        for (const m of people.values()) {
          const r = ctx.levels.onVoiceMinute(guild.id, m.id, s);
          if (r && r.after > r.before) await levelUp(ctx, m, r.after, null).catch(() => {});
        }
      }
    }
  }, 60000);

  // Reminders
  every(20000, async () => {
    const due = ctx.store.q('SELECT * FROM reminders WHERE due_at <= ? ORDER BY due_at LIMIT 25').all(Date.now());
    for (const r of due) {
      ctx.store.q('DELETE FROM reminders WHERE id = ?').run(r.id);
      const e = embed(COLORS.accent).setTitle('⏰ Reminder').setDescription(r.text.slice(0, 3000));
      const ch = r.channel_id && (await ctx.client.channels.fetch(r.channel_id).catch(() => null));
      if (ch?.isTextBased()) await ch.send({ content: `<@${r.user_id}>`, embeds: [e], allowedMentions: { users: [r.user_id] } }).catch(() => {});
      else (await ctx.client.users.fetch(r.user_id).catch(() => null))?.send({ embeds: [e] }).catch(() => {});
    }
  });

  // VRChat status: refresh every 2 minutes, post changes to servers that asked for alerts
  every(120000, async () => {
    const next = await fetchStatus();
    const prev = ctx.store.get('vrchat.status');
    ctx.store.set('vrchat.status', next);
    ctx.status.current = next;
    const changes = diffStatus(prev, next);
    if (!changes.length) return;
    const lines = changes.map((c) => c.type === 'component' ? `${componentIcon(c.to)} **${c.name}**: ${humanStatus(c.from)} → ${humanStatus(c.to)}`
      : c.type === 'incident-new' ? `🚨 **New incident:** [${c.incident.name}](${c.incident.url}) (${humanStatus(c.incident.status)})`
      : c.type === 'incident-update' ? `📝 **Update:** [${c.incident.name}](${c.incident.url}) is now ${humanStatus(c.incident.status)}`
      : `✅ **Resolved:** [${c.incident.name}](${c.incident.url})`);
    const e = statusEmbed(next, null).setTitle('VRChat status changed').setDescription(lines.join('\n').slice(0, 4000));
    for (const guild of ctx.client.guilds.cache.values()) {
      const id = ctx.store.settings(guild.id).vrchat.statusChannelId;
      const ch = id && guild.channels.cache.get(id);
      if (ch?.isTextBased()) await ch.send({ embeds: [e] }).catch(() => {});
    }
  }, 3000);

  // VRChat group instances: one live post per server that asked for it
  const instancePayload = (t) => ({ embeds: [embed(COLORS.accent).setTitle(t.title).setDescription(t.description).setFooter({ text: t.footer }).setTimestamp()] });
  every(180000, async () => {
    for (const guild of ctx.client.guilds.cache.values()) {
      await updateInstancePost(ctx, guild, instancePayload).catch((e) => log.warn(`Group instances for ${guild.id}`, e.message || e));
    }
  }, 20000);

  // Birthdays: role on for the day, one wish, role off the next day
  const wish = (ch, text, m) => ch.send({ content: `${m}`, embeds: [embed(COLORS.welcome).setDescription(text).setThumbnail(m.displayAvatarURL({ size: 256 }))], allowedMentions: { users: [m.id] } });
  every(600000, async () => {
    for (const guild of ctx.client.guilds.cache.values()) await runBirthdays(ctx, guild, { post: wish }).catch((e) => log.warn(`Birthdays for ${guild.id}`, e.message || e));
  }, 30000);

  // Giveaways that have reached their end time
  every(30000, async () => {
    for (const g of ctx.giveaways.due()) await finishGiveaway(ctx, g.id).catch((e) => log.warn(`Giveaway ${g.id}`, e.message || e));
  }, 15000);

  // Player numbers every 5 minutes
  every(300000, async () => {
    const [steam, online] = await Promise.all([steamPlayers().catch(() => null), ctx.vrchat.configured ? ctx.vrchat.onlineCount() : Promise.resolve(null)]);
    if (steam != null || online != null) ctx.players.record(Date.now(), steam, online);
  }, 8000);
}
