// Where music can come from. YouTube is off unless the bot owner turns it on (MUSIC_YOUTUBE=true)
// and the server hasn't turned it off: playing YouTube through a bot is against YouTube's terms.
import { spawn } from 'node:child_process';

export const RADIO = {
  // SomaFM: listener-supported internet radio with public streams (https://somafm.com)
  groovesalad: { name: 'SomaFM Groove Salad (ambient/downtempo)', url: 'https://ice2.somafm.com/groovesalad-128-mp3' },
  defcon: { name: 'SomaFM DEF CON Radio (electronic)', url: 'https://ice2.somafm.com/defcon-128-mp3' },
  lush: { name: 'SomaFM Lush (vocal chill)', url: 'https://ice2.somafm.com/lush-128-mp3' },
  synphaera: { name: 'SomaFM Synphaera (space music)', url: 'https://ice2.somafm.com/synphaera-128-mp3' },
  dronezone: { name: 'SomaFM Drone Zone (ambient)', url: 'https://ice2.somafm.com/dronezone-128-mp3' },
  christmas: { name: 'SomaFM Christmas Lounge', url: 'https://ice2.somafm.com/christmas-128-mp3' },
};

const YT = /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i;
const SC = /^(https?:\/\/)?((www|m|on)\.)?soundcloud\.com\//i;
const AUDIO_FILE = /\.(mp3|ogg|opus|m4a|aac|flac|wav|webm)(\?.*)?$/i;

/** What a /play input is: youtube, soundcloud, a direct audio/stream link, another web page, or a search. */
export function classify(input) {
  const s = String(input || '').trim();
  if (/^https?:\/\//i.test(s)) {
    if (YT.test(s)) return { kind: 'youtube', url: s };
    if (SC.test(s)) return { kind: 'soundcloud', url: s };
    if (AUDIO_FILE.test(s) || /\/(stream|listen|live)(\b|\/|$)|icecast|shoutcast|:\d{4,5}\/|^https?:\/\/(ice\d*|stream\d*|radio)\.|-(mp3|aac|ogg|opus)(\?|$)/i.test(s)) return { kind: 'direct', url: s };
    return { kind: 'page', url: s };
  }
  if (YT.test(s)) return { kind: 'youtube', url: 'https://' + s };
  if (SC.test(s)) return { kind: 'soundcloud', url: 'https://' + s };
  return { kind: 'search', query: s };
}

export function youtubeAllowed(globalOn, guildSetting) {
  return Boolean(globalOn) && guildSetting !== false;
}

/** The yt-dlp search prefix for a plain-text search: YouTube if allowed, else SoundCloud. */
export const searchPrefix = (ytAllowed) => (ytAllowed ? 'ytsearch5:' : 'scsearch5:');

export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return 'live';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}

export class SourceError extends Error {}

function runYtDlp(bin, args, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new SourceError('Looking that up took too long.')); }, timeoutMs);
    p.stdout.on('data', (d) => { out += d; if (out.length > 20e6) p.kill(); });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(t); reject(new SourceError(e.code === 'ENOENT' ? 'yt-dlp is not installed on the bot\'s server.' : e.message)); });
    p.on('close', (code) => { clearTimeout(t); code === 0 ? resolve(out) : reject(new SourceError(cleanError(err))); });
  });
}

function cleanError(err) {
  const line = String(err).split('\n').find((l) => l.includes('ERROR')) || 'That couldn\'t be played.';
  if (/Sign in to confirm|bot/i.test(line)) return 'YouTube is blocking the bot right now. Try SoundCloud, a radio station, or a direct link.';
  if (/Private|unavailable|removed/i.test(line)) return 'That track is private or no longer available.';
  return line.replace(/^.*ERROR:\s*(\[[^\]]+\]\s*)?/, '').slice(0, 200);
}

function toTrack(e, requestedBy) {
  return {
    title: e.title || e.webpage_url || e.url || 'Unknown',
    url: e.webpage_url || e.original_url || e.url,
    duration: e.is_live ? null : (e.duration ?? null),
    author: e.uploader || e.channel || e.artist || null,
    thumbnail: e.thumbnail || e.thumbnails?.[e.thumbnails.length - 1]?.url || null,
    source: /soundcloud/i.test(e.extractor_key || e.ie_key || e.webpage_url || '') ? 'soundcloud' : /youtube/i.test(e.extractor_key || e.ie_key || e.webpage_url || '') ? 'youtube' : 'web',
    live: Boolean(e.is_live),
    requestedBy,
  };
}

/** Drops tracks longer than MUSIC_MAX_TRACK_MINUTES (live streams and unknown lengths stay). */
export function limitLength(tracks, maxMinutes) {
  if (!maxMinutes) return tracks;
  const keep = tracks.filter((t) => !t.duration || t.duration <= maxMinutes * 60);
  if (!keep.length) throw new SourceError(`That's longer than ${maxMinutes} minutes, the most this bot plays.`);
  return keep;
}

/**
 * Turns a /play input into tracks (a playlist gives several). `opts` = { ytDlp, youtube, maxTracks }.
 */
export async function resolve(input, requestedBy, opts) {
  const c = classify(input);
  if (c.kind === 'youtube' && !opts.youtube) throw new SourceError('YouTube is switched off on this bot. Try a SoundCloud link, a radio station (/radio) or a direct audio link.');
  if (c.kind === 'direct') return [{ title: decodeURIComponent(c.url.split('/').pop().split('?')[0]) || c.url, url: c.url, duration: null, author: null, thumbnail: null, source: 'direct', live: !AUDIO_FILE.test(c.url), requestedBy, direct: true }];
  const target = c.kind === 'search' ? searchPrefix(opts.youtube) + c.query : c.url;
  const json = await runYtDlp(opts.ytDlp, ['-J', '--flat-playlist', '--no-warnings', '--playlist-end', String(opts.maxTracks || 100), target]);
  const j = JSON.parse(json);
  let entries = j.entries ? j.entries.filter(Boolean) : [j];
  if (c.kind === 'search') entries = entries.slice(0, 1);
  const tracks = entries.map((e) => toTrack(e, requestedBy)).filter((t) => t.url);
  if (!opts.youtube && tracks.some((t) => t.source === 'youtube')) throw new SourceError('That link leads to YouTube, which is switched off on this bot.');
  if (!tracks.length) throw new SourceError('Nothing found for that.');
  return limitLength(tracks, opts.maxTrackMinutes);
}

/** Search results for autocomplete: up to 5 {name, value}. */
export async function searchChoices(query, opts) {
  if (!query || query.length < 3 || /^https?:/i.test(query)) return [];
  const json = await runYtDlp(opts.ytDlp, ['-J', '--flat-playlist', '--no-warnings', searchPrefix(opts.youtube) + query], 8000);
  const j = JSON.parse(json);
  return (j.entries || []).filter(Boolean).slice(0, 5).map((e) => {
    const t = toTrack(e);
    return { name: `${t.title}${t.author ? ' — ' + t.author : ''} (${formatDuration(t.duration)})`.slice(0, 100), value: (t.url || '').slice(0, 100) };
  }).filter((c) => c.value);
}

/** The direct audio URL for a track (yt-dlp -g), so ffmpeg can stream it. */
export async function streamUrl(track, opts) {
  if (track.direct) return track.url;
  const out = await runYtDlp(opts.ytDlp, ['-f', 'bestaudio/best', '-g', '--no-warnings', '--no-playlist', track.url]);
  const url = out.trim().split('\n')[0];
  if (!/^https?:/.test(url)) throw new SourceError('Couldn\'t get the audio for that track.');
  return url;
}
