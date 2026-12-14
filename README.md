<div align="center">

<img src="src/web/public/icon.svg" width="96" alt="">

# MNH

**A Discord bot and website for VRChat communities, *competing in the multiverse*.**

A free, open-source VRChat Discord bot with a web dashboard: members link their VRChat accounts, earn levels, get welcomed and pick roles, and your server can show VRChat status and play music in voice.

Link VRChat accounts · levels and leaderboards · welcomer · auto roles · click-an-emoji roles · VRChat status and player counts · music in voice · moderation

**[🌐 Website](https://mnh.etworks.xyz/)** · **[📖 Wiki](https://github.com/Edx-X11/MNH/wiki)** · themed with [E_DX Rose](https://rose.etworks.xyz/) · made by [Maddie/Matta (E_DX)](https://maddie.etworks.xyz/) · GPL-3.0

</div>

---

## What it does

| | |
| --- | --- |
| 🔗 **VRChat linking** | `/vrchat link` finds your VRChat account, gives you a code like `MNH-7QX2-K9PD` to put in your bio, and `Verify` checks it. Servers can give linked members a role. `/vrchat profile` shows anyone's linked account. |
| ⭐ **Levels** | XP for chatting (once a minute, so spam doesn't pay) and for time in voice with other people. `/rank`, `/leaderboard`, level-up messages and roles that are given at set levels. |
| 👋 **Welcomer** | Welcome and goodbye messages with `{user}`, `{server}`, `{countth}` and more, in a channel or by DM. |
| 🎭 **Roles** | `/autorole` gives roles on join. `/reactionrole` posts panels where people click an emoji to get a role (toggle, add-only or pick-one). |
| 🟢 **VRChat status** | Reads [status.vrchat.com](https://status.vrchat.com/) every 2 minutes and posts alerts when something breaks or is fixed. `/vrchat status`. |
| 📈 **Players** | Players on Steam (from the Steam Web API, the same numbers as [SteamDB's chart](https://steamdb.info/app/438100/charts/)) and people online on VRChat, every 5 minutes, with 24 h and 7 day charts. `/vrchat players`. |
| 🎵 **Music** | `/play` SoundCloud, radio streams, audio links and searches, `/radio` presets, a queue with buttons, loop, shuffle, volume and a DJ role. YouTube can be switched on (see below). |
| 🛡️ **Moderation** | `/warn`, `/timeout`, `/kick`, `/ban`, `/purge`, `/slowmode` and a log channel for joins, leaves, bans, and deleted or edited messages. |
| 🧰 **Utility** | `/serverinfo`, `/userinfo`, `/avatar`, `/remind`, `/help`, `/ping`. |
| 🔒 **Privacy** | `/privacy export` and `/privacy delete`, on Discord and on the website. |
| 🌐 **Website** | Log in with Discord to see your levels in each server, link VRChat, view leaderboards, VRChat status with charts, and download or delete your data. Dark (E_DX Rose) or light (Rose Dawn), matching your device unless you pick one with the sun/moon button; it needs no JavaScript. |

The bot's status says **Competing in the multiverse**.

## Commands

Full details for every command: **[Commands on the wiki](https://github.com/Edx-X11/MNH/wiki/Commands)**.

<details><summary>All commands</summary>

| Group | Commands |
| --- | --- |
| General | `/help` `/ping` `/about` |
| Levels | `/rank [user]` `/leaderboard [page]` · admins: `/levels give / set-level / reset / reward-add / reward-remove / rewards` |
| VRChat | `/vrchat link / verify / unlink / profile / status / players` |
| Roles | `/autorole add / remove / list` · `/reactionrole panel / add / remove / list` |
| Music | `/play` `/radio` `/queue` `/nowplaying` `/skip` `/pause` `/resume` `/stop` `/volume` `/loop` `/shuffle` `/remove` `/leave` |
| Moderation | `/warn` `/warnings` `/clearwarns` `/timeout` `/untimeout` `/kick` `/ban` `/unban` `/purge` `/slowmode` |
| Utility | `/serverinfo` `/userinfo` `/avatar` `/remind` `/privacy` |
| Setup | `/setup welcome / goodbye / logs / levels / vrchat / music / show` |

</details>

Admin commands are hidden from people without the matching Discord permission. Server owners can change who sees what in **Server Settings → Integrations → MNH**.

## Setting it up on a server

1. Invite MNH (the website's **Add MNH to a server** button). If the website says **Run your own MNH** instead, that copy is private (`PUBLIC_INVITE=false`): host your own.
2. Drag MNH's role **above** every role it should hand out.
3. `/setup welcome channel:#welcome enabled:true` and `/setup welcome test:true` to see it.
4. `/autorole add role:@Member`
5. `/reactionrole panel title:"Pick your platform"`, then `/reactionrole add message:<link> emoji:🥽 role:@PC VR`
6. `/setup levels announce:#level-ups` and `/levels reward-add level:10 role:@Regular`
7. `/setup vrchat verified-role:@Verified status-alerts:#vrchat-status`
8. `/setup logs channel:#mod-log`
9. `/setup show` to check everything.

## Hosting it yourself (VPS)

The short version is below. The wiki has the long one: [Self-hosting](https://github.com/Edx-X11/MNH/wiki/Self-Hosting), [Configuration](https://github.com/Edx-X11/MNH/wiki/Configuration), [Updating and backups](https://github.com/Edx-X11/MNH/wiki/Updating-and-Backups), [Troubleshooting](https://github.com/Edx-X11/MNH/wiki/Troubleshooting).

You need a Linux server with Docker, and a domain name if you want the website.

### 1. The Discord app

On [discord.com/developers/applications](https://discord.com/developers/applications):

1. **New Application**, name it MNH.
2. **Bot**: Reset Token → copy it. Under *Privileged Gateway Intents* turn on **Server Members Intent**. (Only turn on *Message Content Intent* if you want deleted message text in log channels.)
3. **OAuth2**: copy the Client ID and Client Secret, and add a Redirect: `https://your-domain/auth/callback`.

### 2. A VRChat account for the bot (optional)

Linking reads public VRChat profiles, which needs a logged-in VRChat account.

1. Make a **new** VRChat account just for the bot. Don't use your own.
2. Turn on 2FA with an **authenticator app**. When it shows the QR code, also copy the text secret under it: that goes in `VRCHAT_TOTP_SECRET`, so the bot can make its own codes.

Without this, everything else still works, including status and Steam player counts.

### 3. Run it

```bash
git clone https://github.com/Edx-X11/MNH.git && cd MNH
cp .env.example .env && nano .env          # fill in the settings
docker compose up -d --build
docker compose run --rm mnh node scripts/deploy-commands.js   # register the slash commands
docker compose logs -f
```

The website listens on `127.0.0.1:8080`. Put a reverse proxy in front for HTTPS, for example with Caddy:

```
mnh.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

<details><summary>Without Docker</summary>

Needs Node.js 22.13 or newer (24 recommended), `ffmpeg` and [`yt-dlp`](https://github.com/yt-dlp/yt-dlp).

```bash
npm install
cp .env.example .env && nano .env
npm run deploy-commands
npm start
```

Keep it running with systemd or pm2. Data lives in `data/mnh.db` (SQLite): back that file up.
</details>

### About YouTube

YouTube's terms don't allow bots to play its audio, so YouTube is **off** unless you set `MUSIC_YOUTUBE=true`. When it's off, searches use SoundCloud and YouTube links are politely refused. Server admins can also turn it off for their server with `/setup music youtube:false`. Running with YouTube on is your choice and your responsibility.

## Developing

```bash
npm install
npm test               # unit tests (levels, linking, status, players, music queue, website)
npm run check          # every slash command builds and keeps Discord's limits
npm run deploy-commands -- --dev   # register commands in DISCORD_DEV_GUILD_ID only (instant)
```

```
src/
  index.js           start-up
  config.js          settings from .env
  db.js              SQLite (node:sqlite) tables and settings
  theme.js           E_DX Rose colours
  core/              levels, templates, TOTP, emoji (no Discord code: easy to test)
  services/          VRChat API + linking, status.vrchat.com, player counts, music
  bot/               Discord client, events, commands/
  web/               website (plain node:http), styles in web/public/
test/                node:test tests
wiki/                the wiki pages (published by .github/workflows/wiki.yml)
```

## Data and privacy

MNH keeps only what its features need: your Discord ID, XP per server, your VRChat link if you make one, reminders and moderation warnings. It does not store message text. See the [privacy policy](privacy-policy.md) and [terms](terms-of-service.md). Contact: [admin@etworks.xyz](mailto:admin@etworks.xyz).

MNH is not made by or connected with VRChat Inc., Valve or Discord.

## Licence

[GNU GPL v3.0](LICENSE).
