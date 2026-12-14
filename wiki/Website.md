# Website

MNH comes with a small website, themed with E_DX Rose. It runs in the same program as the bot. The address depends on who runs the bot (it's `PUBLIC_URL` in [[Configuration]]).

## Pages

| Page | Address | Needs login? | What's there |
| --- | --- | --- | --- |
| Home | `/` | No | What MNH does, **Add MNH to a server**, current player numbers. |
| VRChat status | `/status` | No | Everything from status.vrchat.com, incidents, maintenance, and player charts for 24 hours (`?range=day`) or 7 days (`?range=week`). |
| My profile | `/me` | Yes | Your VRChat link (link, verify, unlink), your level in every server you share with MNH, download or delete your data. |
| Servers | `/servers` | Yes, with Manage Server | The server dashboard: see [Server dashboard](#server-dashboard) below. |
| Leaderboard | `/leaderboard/<server id>` | Yes, and you must be in that server | The full leaderboard with names and avatars, 25 per page. |
| FAQ | `/faq` | No | Answers to common questions for members and admins. |
| Privacy, Terms | `/privacy`, `/terms` | No | The privacy policy and terms. |
| Invite | `/invite` | No | Goes straight to Discord's invite page for MNH. |

## Server dashboard

**Servers** lists every server you share with MNH where you have **Manage Server** (or own it). Each server has:

| Section | What you can do |
| --- | --- |
| Overview | See whether MNH is online and for how long, whether its VRChat login works, member counts, every setting at a glance, and the last 10 changes made on the dashboard (who, what, when). |
| Welcome and goodbye | Turn them on or off, pick the channel, edit the message and the optional DM, and see a preview of the saved message filled in for you. |
| Auto roles | Add roles given on join (for people, bots or everyone) and remove them. |
| Levels | Turn XP on or off, pick where level-ups go (or nowhere), edit the level-up message, the message cooldown, voice XP and whether members keep every reward role, and add or remove level rewards. |
| Members | Everyone with XP, 25 per page, with their level, XP and whether they've linked VRChat. Search by the start of a name, and set someone's XP. |
| VRChat | The role for linked members, the channel for VRChat status alerts, and the live list of your VRChat group's instances (the group and where to keep the list). |
| Logs | The log channel. |
| Music | The DJ role, and YouTube if the bot owner allows it. |
| Role panels | Every reaction-role message, with its emojis and roles. Make or change them with `/reactionrole add`. |

These are the same settings as `/setup`, `/autorole` and `/levels`, so a change in one place shows in the other. Every change is checked on the server: Manage Server is checked again with Discord on every page, channels must be ones MNH can post in, and roles must be ones MNH can give (below its own role, not managed by an integration). Auto roles with Administrator are refused.

Setting XP on the dashboard updates level reward roles straight away and doesn't post a level-up message. Members link and unlink VRChat themselves; admins can't do it for them.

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
| `/robots.txt`, `/sitemap.xml` | For search engines: the public pages (Home, VRChat status, FAQ, Privacy, Terms) may be indexed; login pages, the dashboard and the JSON addresses may not. |
| `/healthz` | `{ "ok": true, "discord": true, "guilds": 12 }`, for uptime monitors. |

## Security

- No JavaScript at all: the pages are plain HTML and CSS, with a strict Content Security Policy.
- Every form has an anti-forgery token, and cookies are `HttpOnly` and `SameSite=Lax` (and `Secure` on https).
- The dashboard keeps the last 100 changes per server (who made them and what changed). They're in **Download my data**, deleted with **Delete my data**, and removed with the rest of a server's data when MNH leaves it.
- Public pages have a description, a canonical address and link-preview tags. Every page that needs a login says `noindex`, so search engines leave it out.
- Two cookies, both strictly necessary: `mnh_sid` (your login) and `mnh_state` (protects the login for 10 minutes). No tracking.
