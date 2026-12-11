// Plays a server's queue in a voice channel: yt-dlp finds the audio, ffmpeg decodes it,
// @discordjs/voice sends it. Leaves by itself when the channel empties or nothing plays.
import { spawn } from 'node:child_process';
import {
  AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus,
  createAudioPlayer, createAudioResource, entersState, joinVoiceChannel,
} from '@discordjs/voice';
import { Queue } from './queue.js';
import { streamUrl, SourceError } from './sources.js';
import { logger } from '../../log.js';

const log = logger('music');
const IDLE_LEAVE_MS = 3 * 60 * 1000;

export class GuildMusic {
  constructor(manager, guild) {
    this.manager = manager;
    this.guild = guild;
    this.queue = new Queue(manager.cfg.maxQueue);
    this.volume = 0.6;
    this.textChannel = null;
    this.connection = null;
    this.ffmpeg = null;
    this.idleTimer = null;
    this.startedAt = 0;
    this.player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    this.player.on(AudioPlayerStatus.Idle, () => this.next().catch((e) => log.warn('next failed', e)));
    this.player.on('error', (e) => { log.warn('player error: ' + e.message); this.say(`⚠️ Couldn't play **${this.queue.current?.title ?? 'that'}**: ${e.message}`); });
  }

  get channelId() { return this.connection?.joinConfig.channelId || null; }

  async join(voiceChannel) {
    if (this.connection && this.channelId === voiceChannel.id) return;
    this.connection?.destroy();
    this.connection = joinVoiceChannel({ channelId: voiceChannel.id, guildId: this.guild.id, adapterCreator: this.guild.voiceAdapterCreator, selfDeaf: true });
    this.connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([entersState(this.connection, VoiceConnectionStatus.Signalling, 5000), entersState(this.connection, VoiceConnectionStatus.Connecting, 5000)]);
      } catch { this.destroy(); }
    });
    await entersState(this.connection, VoiceConnectionStatus.Ready, 20000);
    this.connection.subscribe(this.player);
  }

  async enqueue(tracks, { next = false } = {}) {
    const r = this.queue.add(tracks, next);
    if (!this.queue.current) await this.next();
    return r;
  }

  async next() {
    this.killFfmpeg();
    const t = this.queue.advance();
    if (!t) { this.armIdle(); return null; }
    clearTimeout(this.idleTimer);
    const maxSec = this.manager.cfg.maxTrackMinutes * 60;
    if (t.duration && maxSec && t.duration > maxSec) {
      this.say(`⏭️ Skipped **${t.title}**: longer than ${this.manager.cfg.maxTrackMinutes} minutes.`);
      this.queue.current = null;
      return this.next();
    }
    try {
      const url = await streamUrl(t, this.manager.cfg);
      this.ffmpeg = spawn(this.manager.cfg.ffmpeg, [
        '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-loglevel', 'error',
        '-i', url, '-vn', '-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1',
      ], { stdio: ['ignore', 'pipe', 'ignore'] });
      this.ffmpeg.on('error', (e) => this.say(e.code === 'ENOENT' ? '⚠️ ffmpeg is not installed on the bot\'s server.' : '⚠️ ' + e.message));
      const resource = createAudioResource(this.ffmpeg.stdout, { inputType: StreamType.Raw, inlineVolume: true, metadata: t });
      resource.volume.setVolume(this.volume);
      this.resource = resource;
      this.player.play(resource);
      this.startedAt = Date.now();
      this.manager.onNowPlaying?.(this, t);
      return t;
    } catch (e) {
      this.say(`⚠️ Couldn't play **${t.title}**: ${e instanceof SourceError ? e.message : 'the source didn\'t answer.'}`);
      this.queue.current = null;
      return this.next();
    }
  }

  setVolume(pct) { this.volume = Math.max(0, Math.min(150, pct)) / 100; this.resource?.volume?.setVolume(this.volume); }
  pause() { return this.player.pause(); }
  resume() { return this.player.unpause(); }
  get paused() { return this.player.state.status === AudioPlayerStatus.Paused; }
  skip() { if (this.queue.loop === 'track') this.queue.loop = 'off'; this.player.stop(true); }
  elapsedSeconds() { return this.startedAt ? Math.floor((Date.now() - this.startedAt) / 1000) : 0; }

  stop() { this.queue.clear(); this.queue.current = null; this.queue.loop = 'off'; this.player.stop(true); this.killFfmpeg(); }

  armIdle() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { this.say('👋 Nothing left to play, so I left the voice channel.'); this.destroy(); }, IDLE_LEAVE_MS);
  }

  /** Called when people move: leave if the bot is alone. */
  checkAlone() {
    const ch = this.channelId && this.guild.channels.cache.get(this.channelId);
    if (!ch) return;
    const humans = ch.members.filter((m) => !m.user.bot).size;
    if (humans === 0) { clearTimeout(this.aloneTimer); this.aloneTimer = setTimeout(() => this.checkAloneNow(), 60000); }
    else clearTimeout(this.aloneTimer);
  }

  checkAloneNow() {
    const ch = this.channelId && this.guild.channels.cache.get(this.channelId);
    if (ch && ch.members.filter((m) => !m.user.bot).size === 0) { this.say('👋 Everyone left the voice channel, so I stopped the music.'); this.destroy(); }
  }

  say(text) { this.textChannel?.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {}); }

  killFfmpeg() { if (this.ffmpeg && !this.ffmpeg.killed) this.ffmpeg.kill('SIGKILL'); this.ffmpeg = null; }

  destroy() {
    clearTimeout(this.idleTimer); clearTimeout(this.aloneTimer);
    this.stop();
    this.connection?.destroy();
    this.connection = null;
    this.manager.players.delete(this.guild.id);
  }
}

export class MusicManager {
  constructor(cfg) { this.cfg = cfg; this.players = new Map(); this.onNowPlaying = null; }
  get(guild) {
    let p = this.players.get(guild.id);
    if (!p) { p = new GuildMusic(this, guild); this.players.set(guild.id, p); }
    return p;
  }
  peek(guildId) { return this.players.get(guildId) || null; }
}
