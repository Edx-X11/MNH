# VRChat status and players

## Status

MNH reads [status.vrchat.com](https://status.vrchat.com/) (VRChat's official status page) **every 2 minutes**.

`/vrchat status` shows:

- the overall status (*All Systems Operational*, *Partial Outage*, …),
- each service (API and website, authentication, social, SDK uploads, realtime and so on) and each region, with 🟢🟡🟠🔴🔧,
- any open incidents with their latest update,
- planned maintenance with its start time,
- current player numbers.

### Alerts

```
/setup vrchat status-alerts:#vrchat-status
/setup vrchat alerts-off:true
```

When something changes, MNH posts one message listing what changed:

- 🟠 **API / Website**: Operational → Partial outage
- 🚨 **New incident**: *Login issues* (Investigating)
- 📝 **Update**: *Login issues* is now Monitoring
- ✅ **Resolved**: *Login issues*

Alerts only cover changes, so nothing is posted while everything stays the same. If MNH was offline when something changed, it posts the difference when it comes back.

Tip: give the channel a role ping with Discord's own **Follow** feature, or let people mute it. MNH itself never pings for alerts.

## Your group's instances

MNH can keep one live post listing your VRChat group's open instances: the world, how many people are in it, whether it's Group Public, Group+ or Group only, the region, and a link that opens VRChat straight into it.

```
/setup vrchat group:https://vrc.group/ABC.1234 instances:#instances
/setup vrchat instances-off:true
```

- `group:` takes the group's link, its code (like `ABC.1234`) or its `grp_` ID. You can set both on the dashboard too (**VRChat**).
- **MNH's VRChat account must be a member of the group.** VRChat only shows a group's instances to its members. Invite the bot's account to the group in VRChat; it doesn't need any role.
- In a text channel MNH posts one message; in a **forum** channel it starts one post. Either way it's checked every 3 minutes and **edited only when something changes**, so it never spams. If the post is deleted, MNH makes a new one.
- Only **group** instances show (Group Public, Group+ and Group). Public, friends and invite instances don't belong to the group, so they can't be listed.
- MNH only reads the list. It never joins an instance or invites anyone.

## Players

Every 5 minutes MNH records two numbers:

| Number | Where from | What it counts |
| --- | --- | --- |
| **On Steam** | The Steam Web API (the same source [SteamDB's chart](https://steamdb.info/app/438100/charts/) uses) | People running VRChat through Steam: PC VR and desktop. Not Quest/Android, iOS or Meta PC. |
| **Online on VRChat** | The VRChat API | Everyone online on every platform. Needs the bot's VRChat account (see [[Self-hosting|Self-Hosting]]). |

`/vrchat players` shows both, the 24-hour, 7-day and all-time peaks MNH has seen, and a 24-hour sparkline like `▂▃▅▇▆▄▂`. It links to the SteamDB chart for the full history.

The [[Website]]'s **VRChat status** page has line charts for the last 24 hours and 7 days.

MNH keeps 90 days of numbers. Peaks only count from when your copy of MNH started recording.

### Why not read SteamDB directly?

SteamDB asks people not to scrape it. Its player numbers come from Steam's own API, so MNH asks Steam directly and links to SteamDB for its charts.
