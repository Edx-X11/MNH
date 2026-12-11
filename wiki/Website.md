# Website

MNH comes with a small website, themed with E_DX Rose. It runs in the same program as the bot. The address depends on who runs the bot (it's `PUBLIC_URL` in [[Configuration]]).

## Pages

| Page | Address | Needs login? | What's there |
| --- | --- | --- | --- |
| Home | `/` | No | What MNH does, **Add MNH to a server**, current player numbers. |
| VRChat status | `/status` | No | Everything from status.vrchat.com, incidents, maintenance, and player charts for 24 hours (`?range=day`) or 7 days (`?range=week`). |
| My profile | `/me` | Yes | Your VRChat link (link, verify, unlink), your level in every server you share with MNH, download or delete your data. |
| Leaderboard | `/leaderboard/<server id>` | Yes, and you must be in that server | The full leaderboard with names and avatars, 25 per page. |
| Privacy, Terms | `/privacy`, `/terms` | No | The privacy policy and terms. |
| Invite | `/invite` | No | Goes straight to Discord's invite page for MNH. |

## Logging in

**Log in with Discord** sends you to Discord, which asks if MNH may see:

- **identify**: your username and avatar,
- **guilds**: the list of servers you're in, so MNH can show your levels and leaderboards for the ones it shares with you.

MNH can't read your messages, email or anything else, and it doesn't keep the Discord access token: it reads your name, avatar and server list once, then throws the token away. Your login lasts 14 days. If you join a new server with MNH, log out and in again to see it.

## Linking VRChat on the website

On **My profile**: paste your VRChat profile link or name → **Link** → put the code in your VRChat bio → **Verify**. Same as [[VRChat linking|VRChat-Linking]] in Discord.

## Your data

- **Download my data** gives you a JSON file of everything MNH stores about you.
- **Delete my data** removes your levels everywhere, your VRChat link, reminders and your website login. You have to tick a box first.

## For developers: JSON

| Address | Gives |
| --- | --- |
| `/api/status.json` | The current VRChat status and the latest player numbers. Open to any website (CORS), cached for 60 seconds. |
| `/healthz` | `{ "ok": true, "discord": true, "guilds": 12 }`, for uptime monitors. |

## Security

- No JavaScript at all: the pages are plain HTML and CSS, with a strict Content Security Policy.
- Every form has an anti-forgery token, and cookies are `HttpOnly` and `SameSite=Lax` (and `Secure` on https).
- Two cookies, both strictly necessary: `mnh_sid` (your login) and `mnh_state` (protects the login for 10 minutes). No tracking.
