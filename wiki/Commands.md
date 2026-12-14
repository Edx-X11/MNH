# Commands

Every MNH command, with its options. `[option]` is optional, `<option>` is required. The **Who** column is the Discord permission someone needs by default; server owners can change it in **Server Settings → Integrations → MNH**.

Replies marked *private* are only shown to the person who used the command.

## General

| Command | What it does | Who |
| --- | --- | --- |
| `/help` | Lists every command by group. | Everyone |
| `/ping` | Round-trip and gateway times. *Private.* | Everyone |
| `/about` | What MNH is, how many servers it is in, uptime and a link to the website. *Private.* | Everyone |

## Levels

See [[Levels and XP|Levels-and-XP]].

| Command | Options | What it does | Who |
| --- | --- | --- | --- |
| `/rank` | `[user]` | Level, progress bar, rank, total XP, messages, voice minutes and linked VRChat account. | Everyone |
| `/leaderboard` | `[page]` | The top members, 10 per page. Links to the full leaderboard on the website. | Everyone |
| `/levels give` | `<user> <xp>` | Adds XP. A negative number takes XP away. | Manage Server |
| `/levels set-level` | `<user> <level>` (0–500) | Sets someone to the start of a level. | Manage Server |
| `/levels reset` | `[user] [confirm]` | Resets one person, or with no user and `confirm:true`, everyone in the server. | Manage Server |
| `/levels reward-add` | `<level> <role>` (1–500) | Gives a role when someone reaches a level. | Manage Server |
| `/levels reward-remove` | `<role>` | Stops giving that role. | Manage Server |
| `/levels rewards` | | Lists level roles. | Manage Server |

## VRChat

See [[VRChat linking|VRChat-Linking]] and [[VRChat status and players|VRChat-Status-and-Players]]. These also work in DMs with MNH.

| Command | Options | What it does | Who |
| --- | --- | --- | --- |
| `/vrchat link` | `<account>` | Starts linking: your profile link, `usr_` ID or display name. Gives you a code for your bio. *Private.* | Everyone |
| `/vrchat verify` | | Checks the code in your bio and finishes linking. *Private.* | Everyone |
| `/vrchat unlink` | | Removes your link. *Private.* | Everyone |
| `/vrchat profile` | `[user]` | Shows a linked VRChat profile: name, trust rank, bio, when they joined VRChat. | Everyone |
| `/vrchat status` | | VRChat's status from status.vrchat.com, with incidents and maintenance. | Everyone |
| `/vrchat players` | | Players on Steam and online on VRChat, peaks and a 24 h sparkline. | Everyone |

## Roles

See [[Roles]].

| Command | Options | What it does | Who |
| --- | --- | --- | --- |
| `/autorole add` | `<role> [for]` | Gives a role to new **People** (default), **Bots** or **Everyone**. | Manage Roles |
| `/autorole remove` | `<role>` | Stops giving it. | Manage Roles |
| `/autorole list` | | Lists auto roles. | Manage Roles |
| `/reactionrole panel` | `<title> [description] [channel]` | Posts a role panel. Use `\n` in the description for new lines. | Manage Roles |
| `/reactionrole add` | `<message> <emoji> <role> [mode]` | Adds an emoji → role to any message (a link or an ID). Modes: toggle, add only, pick one. | Manage Roles |
| `/reactionrole remove` | `<message> <emoji>` | Removes an emoji from a message. | Manage Roles |
| `/reactionrole list` | | Every reaction role in the server, grouped by message. | Manage Roles |

## Music

See [[Music]]. You must be in the same voice channel as MNH.

| Command | Options | What it does |
| --- | --- | --- |
| `/play` | `<song> [next]` | Plays a link or searches (with suggestions as you type). `next:true` puts it at the front of the queue. |
| `/radio` | `<station>` | Plays an internet radio station from a list. |
| `/queue` | `[page]` | Shows the queue, total length, loop mode and volume. |
| `/nowplaying` | | The current song with progress and buttons. |
| `/skip` | `[to]` | Skips the song, or jumps to a place in the queue. |
| `/pause` · `/resume` | | Pauses and carries on. |
| `/stop` | | Stops and clears the queue. MNH leaves after 3 minutes of silence. |
| `/volume` | `<percent>` (0–150) | Changes the volume. |
| `/loop` | `<mode>` | Off, this song, or the whole queue. |
| `/shuffle` | | Shuffles the queue. |
| `/remove` | `<place>` | Removes a song from the queue. |
| `/leave` | | MNH leaves the voice channel. |

If the server has a DJ role, only the DJ role, admins, the person who asked for the current song, or someone alone with MNH can skip, stop and change the queue. Anyone can `/play`, `/queue` and `/nowplaying`.

## Moderation

See [[Moderation and logs|Moderation-and-Logs]].

| Command | Options | What it does | Who |
| --- | --- | --- | --- |
| `/warn` | `<user> <reason>` | Warns and DMs them. Shows their warning count. | Timeout Members |
| `/warnings` | `<user>` | Their last 25 warnings. *Private.* | Timeout Members |
| `/clearwarns` | `<user> [id]` | Removes one warning (by its `#number`) or all of them. | Timeout Members |
| `/timeout` | `<user> <for> [reason]` | Times out for e.g. `10m`, `1h 30m`, `2d` (5 seconds to 28 days). | Timeout Members |
| `/untimeout` | `<user>` | Ends a timeout. | Timeout Members |
| `/kick` | `<user> [reason]` | Kicks (DMs them first). | Kick Members |
| `/ban` | `<user> [reason] [delete-days]` | Bans, even someone who isn't in the server. Can delete up to 7 days of their messages. | Ban Members |
| `/unban` | `<user-id> [reason]` | Lifts a ban. | Ban Members |
| `/purge` | `<count> [from]` | Deletes up to 100 recent messages, optionally from one person. | Manage Messages |
| `/slowmode` | `<delay>` | Sets slowmode, e.g. `10s`, `1m`, up to `6h`; `0` turns it off. | Manage Channels |

## Utility

See [[Utility]].

| Command | Options | What it does |
| --- | --- | --- |
| `/serverinfo` | | Owner, members, creation date, channels, roles, boosts and banner. |
| `/userinfo` | `[user]` | Account age, join date, level, VRChat link and roles. |
| `/avatar` | `[user]` | Full-size avatar. Works in DMs. |
| `/remind` | `<in> <about> [private]` | Reminds you after 1 minute to 1 year, here or in your DMs. Up to 25 at a time. |
| `/privacy policy` | | A short summary and a link to the privacy policy. *Private.* |
| `/privacy export` | | Sends you a file of everything MNH stores about you. *Private.* |
| `/privacy delete` | | Deletes your levels, VRChat link and reminders (asks first). *Private.* |

## Birthdays, tickets and giveaways

See [[Birthdays, tickets and giveaways|Birthdays-Tickets-and-Giveaways]].

| Command | Options | What it does | Who |
| --- | --- | --- | --- |
| `/birthday set` | `<day> <month>` | Saves your birthday (no year). *Private.* | Everyone |
| `/birthday remove` | | Forgets it. *Private.* | Everyone |
| `/birthday show` | `[user]` | Shows a birthday. *Private.* | Everyone |
| `/birthday upcoming` | | The next 10 birthdays in this server. *Private.* | Everyone |
| `/ticket open` | | Opens a private ticket channel with staff (same as the button). | Everyone |
| `/ticket close` | | Closes the ticket you're in; the channel is deleted 10 seconds later. | Its opener, staff |
| `/ticket add` | `<user>` | Lets someone else into this ticket. | Staff |
| `/ticket panel` | | Posts the **Open a ticket** button here. | Staff |
| `/giveaway start` | `<prize> <duration> [winners] [channel]` | Starts a giveaway with an **Enter** button. | Manage Server |
| `/giveaway end` | `<message>` | Ends it now and draws the winners. | Manage Server |
| `/giveaway reroll` | `<message> [winners]` | Picks new winners from people who entered and haven't won. | Manage Server |
| `/giveaway list` | | Giveaways still running here. *Private.* | Manage Server |

## Setup

All need **Manage Server**. Every option is optional: only the ones you give are changed. See the feature pages for details.

| Command | Options |
| --- | --- |
| `/setup welcome` | `[enabled] [channel] [message] [dm] [test]` |
| `/setup goodbye` | `[enabled] [channel] [message]` |
| `/setup logs` | `[channel]` (empty turns logs off) |
| `/setup levels` | `[enabled] [announce] [quiet] [message] [voice-xp] [cooldown] [keep-all-rewards] [ignore]` |
| `/setup vrchat` | `[verified-role] [status-alerts] [alerts-off] [group] [instances] [instances-off]` |
| `/setup music` | `[youtube] [dj-role]` |
| `/setup birthdays` | `[enabled] [channel] [role] [timezone] [message]`. Makes a 🎂 Birthday role if you don't pick one. |
| `/setup tickets` | `[staff-role] [panel-channel]`. Makes the private 🎫 Tickets category if there isn't one, and posts the **Open a ticket** button. |
| `/setup show` | Shows everything. |

## Times and durations

Wherever MNH asks for a time, it understands `s`, `m`, `h`, `d` and `w`, alone or together: `90s`, `10m`, `1h 30m`, `2d`, `1w`.
