# Configuration

MNH reads its settings from environment variables, or from a `.env` file next to `package.json` (Docker compose reads the same file). [`.env.example`](https://github.com/Edx-X11/MNH/blob/main/.env.example) lists them all.

Never commit `.env` or share it: it holds your bot token.

Values like `true` can also be written `1`, `yes` or `on`.

## Discord

| Setting | Required | Default | What it is |
| --- | --- | --- | --- |
| `DISCORD_TOKEN` | **Yes** | | The bot token (Developer Portal → Bot → Reset Token). |
| `DISCORD_CLIENT_ID` | **Yes** | | The Application ID (General Information). |
| `DISCORD_CLIENT_SECRET` | With the website | | OAuth2 → Client Secret. For "Log in with Discord". |
| `DISCORD_DEV_GUILD_ID` | No | | A test server's ID, for `deploy-commands --dev`. |

## Website

| Setting | Default | What it is |
| --- | --- | --- |
| `WEB_ENABLED` | `true` | `false` runs the bot without the website (then the client secret and session secret aren't needed). |
| `WEB_PORT` | `8080` | Port to listen on. |
| `WEB_HOST` | `0.0.0.0` | Address to listen on. In Docker, leave it: compose only publishes it on 127.0.0.1. |
| `PUBLIC_INVITE` | `true` | Whether the website offers **Add MNH to a server**. Set it to `false` when **Public Bot** is off in the Developer Portal (only you can add the bot): the website then offers **Run your own MNH**, linking to [[Self-Hosting]], and `/invite` goes there too. |
| `PUBLIC_URL` | `http://localhost:8080` | The address people use, without a trailing `/`. Used for the login redirect, links in embeds, and the `Secure` cookie flag when it starts with `https://`. |
| `SESSION_SECRET` | | **Required with the website.** At least 32 random characters (`openssl rand -hex 32`). Changing it logs everyone out. |

## VRChat

| Setting | Default | What it is |
| --- | --- | --- |
| `VRCHAT_USERNAME` | | The bot's own VRChat account. Without it, linking and the online count are off. |
| `VRCHAT_PASSWORD` | | Its password. |
| `VRCHAT_TOTP_SECRET` | | The authenticator-app secret for that account (spaces are fine). See [Self-hosting](Self-Hosting#2-a-vrchat-account-for-the-bot-optional). |
| `VRCHAT_CONTACT` | `admin@etworks.xyz` | Put **your** email here. It's sent to VRChat in the User-Agent so they can contact the bot's owner. |

## Music

| Setting | Default | What it is |
| --- | --- | --- |
| `MUSIC_ENABLED` | `true` | `false` turns music off everywhere. |
| `MUSIC_YOUTUBE` | `false` | Allows YouTube. Read [Music](Music#about-youtube) first. Servers can still turn it off. |
| `YTDLP_PATH` | `yt-dlp` | Path to yt-dlp. |
| `FFMPEG_PATH` | `ffmpeg` | Path to ffmpeg. |
| `MUSIC_MAX_QUEUE` | `200` | Most songs in one server's queue (also the most taken from one playlist). |
| `MUSIC_MAX_TRACK_MINUTES` | `30` | Longest song allowed. `0` means no limit. Live streams are never limited. |

## Other

| Setting | Default | What it is |
| --- | --- | --- |
| `LOG_MESSAGE_CONTENT` | `false` | Shows the text of deleted and edited messages in log channels. Needs the **Message Content** intent on in the Developer Portal, or MNH can't log in. |
| `DATA_DIR` | `data` | Where the database (`mnh.db`) and backups go. Docker uses `/data` (a volume). |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. |
| `BACKUP_KEEP` | `14` | How many backups `npm run backup` keeps. |

## Per-server settings

Everything else (welcome text, channels, roles, XP numbers, DJ role…) is set per server with `/setup` and stored in the database. See [Commands](Commands#setup).
