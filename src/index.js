// MNH: boots the database, services, Discord bot and (optionally) the website.
import { loadEnvFile, readConfig, configProblems } from './config.js';
import { logger, setLogLevel } from './log.js';
import { openStore } from './db.js';
import { Levels } from './core/levels.js';
import { Birthdays } from './core/birthdays.js';
import { Tickets } from './core/tickets.js';
import { Giveaways } from './core/giveaways.js';
import { VRChat, Linking } from './services/vrchat.js';
import { PlayerHistory } from './services/players.js';
import { MusicManager } from './services/music/player.js';

loadEnvFile();
const cfg = readConfig();
setLogLevel(cfg.logLevel);
const log = logger('mnh');

const problems = configProblems(cfg);
if (problems.length) {
  log.error('MNH can\'t start yet:\n  - ' + problems.join('\n  - ') + '\nSee .env.example for every setting.');
  process.exit(1);
}

const store = openStore(cfg.dataDir);
const vrchat = new VRChat(cfg.vrchat, store);
const ctx = {
  cfg, store,
  levels: new Levels(store),
  birthdays: new Birthdays(store),
  tickets: new Tickets(store),
  giveaways: new Giveaways(store),
  vrchat,
  linking: new Linking(store, vrchat),
  players: new PlayerHistory(store),
  music: new MusicManager(cfg.music),
  status: { current: store.get('vrchat.status') || null },
  client: null,
};
if (!vrchat.configured) log.warn('VRCHAT_USERNAME / VRCHAT_PASSWORD are not set: /vrchat link and the online count are off. Status and Steam players still work.');

const { createBot } = await import('./bot/client.js');
const client = createBot(ctx);

let web = null;
if (cfg.web.enabled) {
  const { startWeb } = await import('./web/server.js');
  web = await startWeb(ctx);
}

await client.login(cfg.discord.token);

let stopping = false;
async function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  log.info(`${sig}: shutting down`);
  for (const gm of ctx.music.players.values()) gm.destroy();
  await client.destroy().catch(() => {});
  await new Promise((r) => (web ? web.close(r) : r()));
  store.close();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => log.error('Unhandled rejection', e));
