// Registers the slash commands with Discord. Run after changing commands:
//   npm run deploy-commands            (everywhere; can take a minute to show up)
//   npm run deploy-commands -- --dev   (only DISCORD_DEV_GUILD_ID; shows up straight away)
//   npm run deploy-commands -- --clear-dev
import { REST, Routes } from 'discord.js';
import { loadEnvFile, readConfig } from '../src/config.js';
import { ALL } from '../src/bot/commands/index.js';

loadEnvFile();
const cfg = readConfig();
const args = new Set(process.argv.slice(2));
if (!cfg.discord.token || !cfg.discord.clientId) { console.error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID first.'); process.exit(1); }
const rest = new REST().setToken(cfg.discord.token);
const body = ALL.map((c) => c.data.toJSON());
const dev = args.has('--dev') || args.has('--clear-dev');
if (dev && !cfg.discord.devGuildId) { console.error('Set DISCORD_DEV_GUILD_ID for --dev.'); process.exit(1); }
const route = dev ? Routes.applicationGuildCommands(cfg.discord.clientId, cfg.discord.devGuildId) : Routes.applicationCommands(cfg.discord.clientId);
const done = await rest.put(route, { body: args.has('--clear-dev') ? [] : body });
console.log(`${args.has('--clear-dev') ? 'Cleared' : 'Registered'} ${done.length} command(s) ${dev ? 'in the dev server' : 'everywhere'}.`);
