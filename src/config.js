// Settings come from environment variables (or a .env file next to package.json).
// Every setting is listed, with an explanation, in .env.example.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Reads KEY=value lines (with optional quotes and # comments) into process.env, without overriding. */
export function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export function readConfig(env = process.env) {
  const c = {
    discord: {
      token: env.DISCORD_TOKEN || '',
      clientId: env.DISCORD_CLIENT_ID || '',
      clientSecret: env.DISCORD_CLIENT_SECRET || '',
      devGuildId: env.DISCORD_DEV_GUILD_ID || '',
      ownerIds: (env.BOT_OWNER_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
    },
    web: {
      enabled: bool(env.WEB_ENABLED, true),
      port: int(env.WEB_PORT, 8080),
      host: env.WEB_HOST || '0.0.0.0',
      publicUrl: (env.PUBLIC_URL || 'http://localhost:8080').replace(/\/+$/, ''),
      sessionSecret: env.SESSION_SECRET || '',
      trustProxy: bool(env.TRUST_PROXY, false),
    },
    vrchat: {
      username: env.VRCHAT_USERNAME || '',
      password: env.VRCHAT_PASSWORD || '',
      totpSecret: (env.VRCHAT_TOTP_SECRET || '').replace(/\s+/g, ''),
      contact: env.VRCHAT_CONTACT || 'admin@etworks.xyz',
    },
    music: {
      enabled: bool(env.MUSIC_ENABLED, true),
      youtube: bool(env.MUSIC_YOUTUBE, false),
      ytDlp: env.YTDLP_PATH || 'yt-dlp',
      ffmpeg: env.FFMPEG_PATH || 'ffmpeg',
      maxQueue: int(env.MUSIC_MAX_QUEUE, 200),
      maxTrackMinutes: int(env.MUSIC_MAX_TRACK_MINUTES, 30),
    },
    // Needs the Message Content intent switched on in the Developer Portal
    logMessageContent: bool(env.LOG_MESSAGE_CONTENT, false),
    dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
    logLevel: env.LOG_LEVEL || 'info',
  };
  return c;
}

/** Problems that stop the bot from starting, as plain sentences. */
export function configProblems(c) {
  const p = [];
  if (!c.discord.token) p.push('DISCORD_TOKEN is missing (Discord Developer Portal → your app → Bot → Reset Token).');
  if (!c.discord.clientId) p.push('DISCORD_CLIENT_ID is missing (Developer Portal → General Information → Application ID).');
  if (c.web.enabled) {
    if (!c.discord.clientSecret) p.push('DISCORD_CLIENT_SECRET is missing (needed for "Log in with Discord" on the website; set WEB_ENABLED=false to run without the website).');
    if (c.web.sessionSecret.length < 32) p.push('SESSION_SECRET must be at least 32 random characters (for example: openssl rand -hex 32).');
  }
  return p;
}
