# Developing

MNH is plain JavaScript (ES modules) on **Node.js 22.13+**, with [discord.js](https://discord.js.org) 14 and SQLite through Node's built-in `node:sqlite`. No build step, no framework for the website.

## Get going

```bash
git clone https://github.com/Edx-X11/MNH.git && cd MNH
npm install
cp .env.example .env     # use a separate test bot and a test server
npm run deploy-commands -- --dev
npm start
```

| Script | Does |
| --- | --- |
| `npm start` | Runs the bot and website. |
| `npm test` | Unit tests (`node:test`). No Discord connection needed. |
| `npm run check` | Builds every slash command and checks Discord's limits; checks the wiki lists every command. |
| `npm run deploy-commands` | Registers commands (`--dev` for the test server, `--clear-dev` to remove them). |
| `npm run backup` | Copies the database. |

## Layout

```
src/
  index.js              start-up: settings, database, services, bot, website
  config.js             reads .env
  log.js                logger
  db.js                 SQLite tables, per-server settings, export/delete
  theme.js              E_DX Rose colours
  core/                 no Discord code, easy to test
    levels.js           XP curve, cooldowns, leaderboard, level roles
    template.js         {placeholders}
    totp.js             2FA codes (RFC 6238)
    emoji.js            emoji parsing for reaction roles
  services/
    vrchat.js           VRChat API client and account linking
    vrcstatus.js        status.vrchat.com
    players.js          Steam numbers and player history
    music/              sources (yt-dlp), queue, player (ffmpeg → Discord voice)
  bot/
    client.js           Discord client, events, background jobs
    helpers.js          welcome, roles, level-ups, mod log
    ui.js               embeds and replies
    commands/           one file per group; index.js collects them
  web/
    server.js           node:http website and Discord login
    render.js           HTML, SVG charts, Markdown
    public/             CSS (edx-rose.css + site.css) and icon
scripts/                deploy-commands, check, backup
test/                   tests
wiki/                   these pages
```

The rule: anything that can work without Discord lives in `core/` or `services/` and has tests. `bot/` is a thin layer that turns Discord events into calls to them.

## Adding a command

Each file in `src/bot/commands/` exports `commands`, an array of:

```js
{
  data: new SlashCommandBuilder().setName('hello').setDescription('Say hello'),
  guildOnly: false,                        // optional: also works in DMs
  async execute(interaction, ctx) { … },
  async autocomplete(interaction, ctx) { … },   // optional
}
```

and optionally `components`: button/menu handlers keyed by the part of the `customId` before the first `:` (for example `mus` handles `mus:skip`).

`ctx` holds everything: `cfg`, `store` (database), `levels`, `vrchat`, `linking`, `players`, `music`, `status`, `client`.

Then:

1. Add the file to `src/bot/commands/index.js` if it's new.
2. Add it to `/help` in `about.js`.
3. Document it on [[Commands]] (CI fails if a command or subcommand is missing from that page).
4. `npm run check && npm test`, then `npm run deploy-commands -- --dev` and try it.

Use the helpers in `ui.js` (`replyOk`, `replyFail`, `embed(COLORS.x)`) so replies look the same everywhere, and write messages people understand without knowing the code.

## Database

Tables are created with `CREATE TABLE IF NOT EXISTS` in `db.js`. To add one, add it there. To change an existing table, add a migration that checks `PRAGMA table_info` first, so old databases upgrade.

Per-server settings are one JSON object per server, merged with `DEFAULT_SETTINGS`: add a default there and it just works for every server.

## Colours

Use `COLORS` from `theme.js`, never raw hex. They come from [E_DX Rose](https://github.com/Edx-X11/E_DX-Rose); the website uses its `edx-rose.css` variables (`var(--edx-bloom1)` and so on).

## Being a good API citizen

- **VRChat**: keep the request queue (one at a time, 1.2 s apart), the cache and the descriptive User-Agent. Don't add features that poll lots of profiles.
- **SteamDB**: don't scrape it; use the Steam Web API.
- **status.vrchat.com**: every 2 minutes is plenty.

## The wiki

These pages live in [`wiki/`](https://github.com/Edx-X11/MNH/tree/main/wiki). When `main` changes, the **Publish wiki** workflow copies them to the GitHub wiki. Link between pages with `[[Page name|File-Name]]`.

## CI

Every push and pull request runs tests on Node 22 and 24, the command check, a start-up check and a Docker build. See `.github/workflows/ci.yml`.

## Licence

GPL-3.0. Contributions are under the same licence.
