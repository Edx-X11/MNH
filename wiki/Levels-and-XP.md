# Levels and XP

Members earn **XP** by chatting and by spending time in voice with other people. XP adds up to **levels**, and admins can give roles at set levels.

Levels are **on** in every server from the start. Each server has its own XP.

## Earning XP

### Messages

- **15–25 XP** per message, chosen at random.
- At most **once every 60 seconds** per person. Sending ten messages in a minute gives the same XP as one, so spam doesn't pay.
- No XP for bots, webhooks, system messages, or channels on the ignore list.

### Voice

- **5 XP per minute** in a voice channel.
- Only when there are **at least 2 people** in the channel who aren't deafened. Being alone, or deafened, gives nothing.
- No XP in the server's AFK channel, or in voice channels on the ignore list.

Admins can change all of these numbers: see [Settings](#settings).

## Levels

Each level needs a bit more XP than the last: going from level *L* to *L*+1 takes **5 × L² + 50 × L + 100 XP** (the same curve MEE6 uses, so the numbers feel familiar).

| Level | XP for this level | Total XP | About how many minutes of chatting* | About how many hours in voice** |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 100 | 100 | 5 | 0.3 |
| 2 | 155 | 255 | 13 | 0.9 |
| 3 | 220 | 475 | 24 | 1.6 |
| 5 | 380 | 1,150 | 58 | 4 |
| 10 | 955 | 4,675 | 234 | 16 |
| 15 | 1,780 | 11,825 | 592 | 40 |
| 20 | 2,855 | 23,850 | 1,193 | 80 |
| 25 | 4,180 | 42,000 | 2,100 | 140 |
| 30 | 5,755 | 67,525 | 3,377 | 226 |
| 40 | 9,655 | 145,700 | 7,285 | 486 |
| 50 | 14,555 | 268,375 | 13,419 | 895 |
| 75 | 31,180 | 835,375 | 41,769 | 2,785 |
| 100 | 54,055 | 1,899,250 | 94,963 | 6,331 |

\* Minutes with at least one message, at 20 XP on average. \*\* At the default 5 XP per minute.

## Checking levels

- `/rank` shows your level, a progress bar, your rank in the server, total XP, messages, voice minutes and your linked VRChat account. `/rank user:@someone` for someone else.
- `/leaderboard` shows the top 10, with 🥇🥈🥉. `page:2` for the next 10.
- The [[Website]] has the full leaderboard with avatars, and your level in every server.

## Level-up messages

By default MNH posts *GG @you, you reached **level 5**!* in the channel where you levelled up. Level-ups from voice are only posted if an announce channel is set.

```
/setup levels announce:#level-ups          post them all in one channel
/setup levels quiet:true                   don't post them at all
/setup levels message:"{user} is now level {level}! 🎉"
```

Placeholders: `{user}` (mention, without a ping), `{username}`, `{displayname}`, `{server}`, `{level}`, `{xp}`. Level-up messages never ping anyone.

## Level roles

```
/levels reward-add level:5 role:@Regular
/levels reward-add level:20 role:@Veteran
/levels rewards
/levels reward-remove role:@Regular
```

- Roles are given as soon as someone reaches the level, and given back if they leave and rejoin.
- Added a level role after people already passed that level? They get it the next time they earn XP from a message.
- **Keep all** (default): members keep every level role they've earned.
- **Highest only**: `/setup levels keep-all-rewards:false` keeps only the highest one and removes the lower ones.
- MNH's role must be above these roles.

## Settings

| Setting | Command | Default |
| --- | --- | --- |
| Levels on or off | `/setup levels enabled:false` | On |
| Where level-ups go | `/setup levels announce:#channel` | The same channel |
| No level-up messages | `/setup levels quiet:true` | Off |
| Level-up text | `/setup levels message:"…"` | *GG {user}, you reached **level {level}**!* |
| Voice XP per minute | `/setup levels voice-xp:10` (0 turns voice XP off) | 5 |
| Seconds between message XP | `/setup levels cooldown:30` (0–3600) | 60 |
| Keep every level role | `/setup levels keep-all-rewards:false` | On |
| Channels with no XP | `/setup levels ignore:#channel` (run again to remove) | None |

XP per message (15–25) can't be changed with a command yet.

## Admin tools

```
/levels give user:@someone xp:500        add XP (negative takes it away)
/levels set-level user:@someone level:10
/levels reset user:@someone
/levels reset confirm:true               everyone in the server: can't be undone
```

XP given or set this way doesn't post a level-up message, but level reward roles are updated. You can also set XP on the website's server dashboard (**Servers → Members**).

## Turning levels off

`/setup levels enabled:false` stops XP and level-ups. Existing XP is kept, so turning it back on carries on where it stopped. To remove the XP as well, use `/levels reset confirm:true`.
