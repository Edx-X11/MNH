import { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, EPHEMERAL } from '../ui.js';
import { COLORS } from '../../theme.js';
import { RADIO, resolve, searchChoices, formatDuration, youtubeAllowed, SourceError } from '../../services/music/sources.js';

const SOURCE_ICON = { youtube: '▶️', soundcloud: '☁️', direct: '📻', web: '🌐' };

function opts(ctx, guildId) {
  const s = ctx.store.settings(guildId).music;
  return { ...ctx.cfg.music, youtube: youtubeAllowed(ctx.cfg.music.youtube, s.youtube) };
}

function controls(gm) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('mus:toggle').setEmoji(gm?.paused ? '▶️' : '⏸️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('mus:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('mus:loop').setEmoji('🔁').setStyle(gm?.queue.loop !== 'off' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('mus:shuffle').setEmoji('🔀').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('mus:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger),
  );
}

function trackLine(t) { return `${SOURCE_ICON[t.source] || '🎵'} [${t.title.slice(0, 80)}](${t.url}) · \`${formatDuration(t.duration)}\``; }

export function nowPlayingMessage(gm, t) {
  const e = embed(COLORS.music).setAuthor({ name: 'Now playing' }).setDescription(trackLine(t))
    .addFields({ name: 'Asked for by', value: t.requestedBy ? `<@${t.requestedBy}>` : '–', inline: true }, { name: 'Up next', value: gm.queue.tracks[0] ? gm.queue.tracks[0].title.slice(0, 60) : 'nothing', inline: true });
  if (t.author) e.setFooter({ text: t.author });
  if (t.thumbnail) e.setThumbnail(t.thumbnail);
  return { embeds: [e], components: [controls(gm)], allowedMentions: { parse: [] } };
}

/** Same voice channel as the bot, and (if the server has a DJ role) allowed to change things. */
function check(i, ctx, { needPlayer = true, control = true } = {}) {
  const gm = ctx.music.peek(i.guildId);
  const vc = i.member.voice.channel;
  if (needPlayer && !gm?.queue.current) return { error: 'Nothing is playing.' };
  if (gm?.channelId && vc?.id !== gm.channelId) return { error: `Join <#${gm.channelId}> first.` };
  if (!gm?.channelId && !vc) return { error: 'Join a voice channel first.' };
  if (control) {
    const dj = ctx.store.settings(i.guildId).music.djRoleId;
    const isDj = !dj || i.member.roles.cache.has(dj) || i.member.permissions.has(PermissionFlagsBits.ManageGuild);
    const alone = vc && vc.members.filter((m) => !m.user.bot).size <= 1;
    const theirs = gm?.queue.current?.requestedBy === i.user.id;
    if (!isDj && !alone && !theirs) return { error: `Only <@&${dj}> can do that while others are listening.` };
  }
  return { gm, vc };
}

async function play(i, ctx, input, { next = false } = {}) {
  if (!ctx.cfg.music.enabled) return replyFail(i, 'Music is switched off on this bot.');
  const vc = i.member.voice.channel;
  if (!vc) return replyFail(i, 'Join a voice channel first.');
  const perms = vc.permissionsFor(i.guild.members.me);
  if (!perms?.has(PermissionFlagsBits.Connect) || !perms.has(PermissionFlagsBits.Speak)) return replyFail(i, `I need **Connect** and **Speak** in ${vc}.`);
  const existing = ctx.music.peek(i.guildId);
  if (existing?.channelId && existing.channelId !== vc.id) return replyFail(i, `I'm already playing in <#${existing.channelId}>.`);
  await i.deferReply();
  let tracks;
  try { tracks = await resolve(input, i.user.id, { ...opts(ctx, i.guildId), maxTracks: ctx.cfg.music.maxQueue }); } catch (e) {
    if (e instanceof SourceError) return i.editReply({ embeds: [embed(COLORS.warning).setDescription('⚠️ ' + e.message)] });
    throw e;
  }
  const gm = ctx.music.get(i.guild);
  gm.textChannel = i.channel;
  try { await gm.join(vc); } catch { gm.destroy(); return i.editReply({ embeds: [embed(COLORS.error).setDescription('⚠️ I couldn\'t join the voice channel. Try again in a moment.')] }); }
  const wasPlaying = Boolean(gm.queue.current);
  const r = await gm.enqueue(tracks, { next });
  const e = embed(COLORS.music);
  if (tracks.length === 1) e.setDescription(`${wasPlaying ? `Queued #${next ? 1 : gm.queue.tracks.length}` : 'Playing'}: ${trackLine(tracks[0])}`);
  else e.setDescription(`Queued **${r.added}** tracks${r.dropped ? ` (${r.dropped} didn't fit: the queue holds ${ctx.cfg.music.maxQueue})` : ''}.`);
  return i.editReply({ embeds: [e] });
}

const cmd = (name, description, build = (b) => b) => build(new SlashCommandBuilder().setName(name).setDescription(description));

export const commands = [
  {
    data: cmd('play', 'Play a song: a link, or search words', (b) => b
      .addStringOption((o) => o.setName('song').setDescription('Link (SoundCloud, radio, audio file' + ' or YouTube if allowed) or search').setRequired(true).setAutocomplete(true).setMaxLength(500))
      .addBooleanOption((o) => o.setName('next').setDescription('Put it at the front of the queue'))),
    execute: (i, ctx) => play(i, ctx, i.options.getString('song'), { next: Boolean(i.options.getBoolean('next')) }),
    async autocomplete(i, ctx) {
      const q = i.options.getFocused();
      const choices = await searchChoices(q, opts(ctx, i.guildId)).catch(() => []);
      return i.respond(choices);
    },
  },
  {
    data: cmd('radio', 'Play an internet radio station', (b) => b.addStringOption((o) => o.setName('station').setDescription('Station').setRequired(true)
      .addChoices(...Object.entries(RADIO).map(([k, v]) => ({ name: v.name, value: k }))))),
    execute: (i, ctx) => play(i, ctx, RADIO[i.options.getString('station')].url),
  },
  {
    data: cmd('skip', 'Skip the current song', (b) => b.addIntegerOption((o) => o.setName('to').setDescription('Jump to this place in the queue').setMinValue(1))),
    async execute(i, ctx) {
      const { gm, error } = check(i, ctx); if (error) return replyFail(i, error);
      const to = i.options.getInteger('to');
      if (to && !gm.queue.skipTo(to)) return replyFail(i, 'There\'s no song at that place.');
      const was = gm.queue.current.title;
      gm.skip();
      return respond(i, { embeds: [embed(COLORS.music).setDescription(`⏭️ Skipped **${was}**.`)] });
    },
  },
  {
    data: cmd('stop', 'Stop the music and clear the queue'),
    async execute(i, ctx) {
      const { gm, error } = check(i, ctx); if (error) return replyFail(i, error);
      gm.stop(); gm.armIdle();
      return respond(i, { embeds: [embed(COLORS.music).setDescription('⏹️ Stopped and cleared the queue.')] });
    },
  },
  {
    data: cmd('leave', 'Make MNH leave the voice channel'),
    async execute(i, ctx) {
      const { gm, error } = check(i, ctx, { needPlayer: false }); if (error) return replyFail(i, error);
      if (!gm) return replyFail(i, 'I\'m not in a voice channel.');
      gm.destroy();
      return respond(i, { embeds: [embed(COLORS.music).setDescription('👋 Left the voice channel.')] });
    },
  },
  {
    data: cmd('pause', 'Pause the music'),
    async execute(i, ctx) { const { gm, error } = check(i, ctx); if (error) return replyFail(i, error); gm.pause(); return replyOk(i, 'Paused.'); },
  },
  {
    data: cmd('resume', 'Carry on playing'),
    async execute(i, ctx) { const { gm, error } = check(i, ctx); if (error) return replyFail(i, error); gm.resume(); return replyOk(i, 'Playing again.'); },
  },
  {
    data: cmd('nowplaying', 'What\'s playing'),
    async execute(i, ctx) {
      const gm = ctx.music.peek(i.guildId);
      if (!gm?.queue.current) return replyFail(i, 'Nothing is playing.');
      const t = gm.queue.current;
      const msg = nowPlayingMessage(gm, t);
      if (t.duration) msg.embeds[0].addFields({ name: 'Progress', value: `${formatDuration(gm.elapsedSeconds())} / ${formatDuration(t.duration)}`, inline: true });
      return respond(i, msg);
    },
  },
  {
    data: cmd('queue', 'What\'s coming up', (b) => b.addIntegerOption((o) => o.setName('page').setDescription('Page').setMinValue(1))),
    async execute(i, ctx) {
      const gm = ctx.music.peek(i.guildId);
      if (!gm?.queue.current) return replyFail(i, 'The queue is empty. Add something with `/play`.');
      const page = (i.options.getInteger('page') || 1) - 1;
      const list = gm.queue.tracks.slice(page * 10, page * 10 + 10).map((t, n) => `\`${page * 10 + n + 1}.\` ${trackLine(t)}`);
      const e = embed(COLORS.music).setTitle('Queue').setDescription(`**Now:** ${trackLine(gm.queue.current)}\n\n${list.join('\n') || '*Nothing after this.*'}`)
        .setFooter({ text: `${gm.queue.tracks.length} queued · ${formatDuration(gm.queue.totalSeconds())} · loop ${gm.queue.loop} · volume ${Math.round(gm.volume * 100)}%` });
      return respond(i, { embeds: [e] });
    },
  },
  {
    data: cmd('volume', 'Change the volume', (b) => b.addIntegerOption((o) => o.setName('percent').setDescription('0 to 150').setRequired(true).setMinValue(0).setMaxValue(150))),
    async execute(i, ctx) { const { gm, error } = check(i, ctx); if (error) return replyFail(i, error); gm.setVolume(i.options.getInteger('percent')); return replyOk(i, `Volume ${i.options.getInteger('percent')}%.`); },
  },
  {
    data: cmd('loop', 'Repeat the song or the whole queue', (b) => b.addStringOption((o) => o.setName('mode').setDescription('What to repeat').setRequired(true)
      .addChoices({ name: 'Off', value: 'off' }, { name: 'This song', value: 'track' }, { name: 'The whole queue', value: 'queue' }))),
    async execute(i, ctx) { const { gm, error } = check(i, ctx); if (error) return replyFail(i, error); gm.queue.loop = i.options.getString('mode'); return replyOk(i, `Loop: **${gm.queue.loop}**.`); },
  },
  {
    data: cmd('shuffle', 'Shuffle the queue'),
    async execute(i, ctx) { const { gm, error } = check(i, ctx); if (error) return replyFail(i, error); gm.queue.shuffle(); return replyOk(i, 'Shuffled.'); },
  },
  {
    data: cmd('remove', 'Remove a song from the queue', (b) => b.addIntegerOption((o) => o.setName('place').setDescription('Its number in /queue').setRequired(true).setMinValue(1))),
    async execute(i, ctx) {
      const { gm, error } = check(i, ctx); if (error) return replyFail(i, error);
      const t = gm.queue.remove(i.options.getInteger('place'));
      return t ? replyOk(i, `Removed **${t.title}**.`) : replyFail(i, 'There\'s no song at that place.');
    },
  },
];

export const components = {
  async mus(i, ctx) {
    const { gm, error } = check(i, ctx);
    if (error) return i.reply({ content: '⚠️ ' + error, flags: EPHEMERAL });
    const action = i.customId.split(':')[1];
    if (action === 'toggle') { if (gm.paused) gm.resume(); else gm.pause(); }
    if (action === 'skip') gm.skip();
    if (action === 'loop') gm.queue.loop = { off: 'queue', queue: 'track', track: 'off' }[gm.queue.loop];
    if (action === 'shuffle') gm.queue.shuffle();
    if (action === 'stop') { gm.stop(); gm.armIdle(); return i.update({ components: [] }); }
    if (action === 'skip') return i.update({ components: [] });
    return i.update({ components: [controls(gm)] });
  },
};
