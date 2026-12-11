# Welcome and goodbye

MNH can greet people when they join, optionally DM them, and post a short message when they leave. Both are **off** until you turn them on.

## Welcome

```
/setup welcome channel:#welcome enabled:true
/setup welcome message:"Hey {user}, welcome to **{server}**! You're our {countth} member. Grab roles in #roles 💖"
/setup welcome test:true
```

The welcome is a card in the E_DX Rose blush colour with:

- a mention of the new member above it (the only ping),
- *Welcome, Name!* as the title, your message underneath,
- their avatar, the server icon, and *Member #123* at the bottom.

`test:true` sends the welcome for **you**, so you can see exactly what new members will get.

### A private welcome DM

```
/setup welcome dm:"Thanks for joining {server}! Link your VRChat account with /vrchat link to get the Verified role."
```

Sent as well as the channel message. To stop it: `/setup welcome dm:off`. People who have DMs from servers turned off won't get it; nothing breaks.

Bots never get a welcome.

## Goodbye

```
/setup goodbye channel:#welcome enabled:true
/setup goodbye message:"**{username}** has left. We're now {count}."
```

Goodbye messages never ping anyone.

## Placeholders

| Placeholder | Becomes | Example |
| --- | --- | --- |
| `{user}` | A mention of the member | @Rose |
| `{username}` | Their username | rose.vr |
| `{displayname}` | Their name in this server | Rose 🌹 |
| `{server}` | The server's name | Multiverse Hub |
| `{count}` | Members now | 1234 |
| `{countth}` | Members now, as "1234th" | 1234th |

Placeholders are not case-sensitive (`{User}` works). Unknown ones are left as they are, so typos are easy to spot. You can use Discord formatting: `**bold**`, `*italic*`, `<#channel-id>` links and emoji. `@everyone` and `@here` in a message are made harmless.

Messages can be up to 1,500 characters.

## Defaults

| | Text |
| --- | --- |
| Welcome | Welcome to \*\*{server}\*\*, {user}! You are member #{count}. |
| Goodbye | \*\*{username}\*\* has left {server}. |

## Turning it off

```
/setup welcome enabled:false
/setup goodbye enabled:false
```

Your text and channel are kept for when you turn it back on.

## If nothing is posted

- MNH needs **View Channel**, **Send Messages** and **Embed Links** in the channel. It checks when you set the channel.
- Whoever runs the bot must have the **Server Members** intent on (see [[Permissions]]).
- With Discord's **membership screening** (rules screen), the join event comes when Discord adds the member, which can be before they accept the rules.
