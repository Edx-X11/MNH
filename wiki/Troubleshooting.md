# Troubleshooting

Start with the bot's log: `docker compose logs --tail 100 mnh` (or `journalctl -u mnh -n 100`). MNH writes problems in plain sentences.

## Starting up

| Log says | Fix |
| --- | --- |
| *MNH can't start yet: DISCORD_TOKEN is missing…* | Fill in the settings it lists in `.env`. See [[Configuration]]. |
| *SESSION_SECRET must be at least 32 random characters* | `openssl rand -hex 32` and paste it in, or set `WEB_ENABLED=false`. |
| *Used disallowed intents* | Turn on **Server Members Intent** in the Developer Portal. If you set `LOG_MESSAGE_CONTENT=true`, turn on **Message Content Intent** too. |
| *An invalid token was provided* | Reset the token in the Developer Portal and paste the new one. |
| *EADDRINUSE* | Something else uses port 8080: change `WEB_PORT` (and the port in `docker-compose.yml`). |
| *VRCHAT_USERNAME / VRCHAT_PASSWORD are not set* | Only a warning: linking is off until you add a VRChat account. |

## Commands

| Problem | Fix |
| --- | --- |
| No slash commands at all | Run `deploy-commands` (see [Self-hosting](Self-Hosting#5-register-the-slash-commands)). Global commands can take a minute; restart Discord (Ctrl+R). |
| Every command shows twice | You registered them both globally and with `--dev`. Run `deploy-commands --clear-dev`. |
| *The application did not respond* | MNH is offline or very busy. Check the log. |
| Admins can't see `/setup` | It needs Manage Server, unless changed in Server Settings → Integrations → MNH. |
| *This command works in a server* | You used a server-only command in DMs. |

## Roles

| Problem | Fix |
| --- | --- |
| *MNH's role must be above …* | Server Settings → Roles: drag MNH's role up. See [[Permissions]]. |
| Reaction role does nothing | MNH's role order, Manage Roles, and that the message wasn't reposted. See [[Roles]]. |
| Auto role not given | Server Members intent on? Role below MNH's? Bot or person (`for:`)? |
| Level roles missing | Run `/levels rewards` to check, then have the member send a message: level roles are checked whenever they earn XP, and when they rejoin. |

## VRChat

| Problem | Fix |
| --- | --- |
| *The bot's VRChat login was refused* | Wrong username or password. MNH waits 10 minutes before trying again. |
| *needs an authenticator-app 2FA secret* | Set `VRCHAT_TOTP_SECRET` (see [Self-hosting](Self-Hosting#2-a-vrchat-account-for-the-bot-optional)). |
| *VRChat refused the 2FA code* | Wrong secret, or the server's clock is off. Check with `timedatectl`; turn on NTP with `sudo timedatectl set-ntp true`. |
| *VRChat is limiting logins* | Too many logins. MNH waits 30 minutes. Don't restart it over and over. |
| Code not found in bio | Save the bio, wait a few seconds, Verify again. |
| No status alerts | `/setup vrchat status-alerts:#channel`, and MNH needs Send Messages and Embed Links there. Alerts only come when something **changes**. |
| Player charts empty | Numbers are recorded every 5 minutes: wait a while after the first start. |

## Music

See [Music](Music#if-it-doesnt-work). Most problems are fixed by updating yt-dlp (rebuild the Docker image).

## Website

| Problem | Fix |
| --- | --- |
| Discord says *Invalid OAuth2 redirect_uri* | Add exactly `PUBLIC_URL` + `/auth/callback` under OAuth2 → Redirects. |
| *That login link expired* | You took over 10 minutes, or cookies are blocked. Try again. |
| Logged out all the time | `PUBLIC_URL` must match the address in your browser (https vs http, www or not). |
| A server is missing from My profile | Log out and in again to refresh your server list. |
| 502 from Caddy or nginx | The bot isn't running, or the port doesn't match. |

## Still stuck?

[Open an issue](https://github.com/Edx-X11/MNH/issues) with the log lines around the problem. **Remove your token and passwords from anything you paste.**
