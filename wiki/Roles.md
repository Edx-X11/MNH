# Roles

Two ways to hand out roles without doing it by hand: **auto roles** when someone joins, and **reaction roles** that people pick by clicking an emoji. For roles earned by levels see [[Levels and XP|Levels-and-XP]]; for the VRChat verified role see [[VRChat linking|VRChat-Linking]].

Before anything else: **MNH's role must be above every role it gives.** See [[Permissions]].

## Auto roles

```
/autorole add role:@Member
/autorole add role:@Bots for:Bots
/autorole add role:@New for:Everyone
/autorole list
/autorole remove role:@New
```

| `for:` | Who gets it |
| --- | --- |
| People (default) | Every new member who isn't a bot |
| Bots | Bots only |
| Everyone | People and bots |

You can have as many as you like. MNH won't give a role with Administrator on join.

> With **membership screening** on, Discord adds the member (and MNH gives the role) before they accept the rules. If the role unlocks channels, that may let people in early. Use Discord's own *Onboarding* for that case, or give the role by reaction instead.

## Reaction roles

People click an emoji on a message and get a role. Click again to lose it (in toggle mode).

### 1. Post a panel

```
/reactionrole panel title:"Pick your platform" description:"Click to get a role.\nClick again to remove it." channel:#roles
```

`\n` starts a new line. MNH replies with the panel's link.

You can also use **any existing message** (one of your own announcements, say) instead of a panel: copy its link with right-click → **Copy Message Link**.

### 2. Add emojis

```
/reactionrole add message:<link> emoji:🥽 role:@PC VR
/reactionrole add message:<link> emoji:🖥️ role:@Desktop
/reactionrole add message:<link> emoji:📱 role:@Android
/reactionrole add message:<link> emoji:<:rose:123456789012345678> role:@Rose fan
```

- MNH adds the first reaction so people can just click it.
- On a panel MNH posted, the list of emoji → role is written into the panel for you.
- Custom emojis must be from a server MNH is in.
- Adding the same emoji again changes its role or mode.
- Use the full message link. A bare message ID only works when you run the command in the same channel as the message.

### 3. Pick a mode

| `mode:` | Clicking | Un-clicking |
| --- | --- | --- |
| **Toggle** (default) | Gives the role | Takes it away |
| **Add only** | Gives the role | Keeps it (good for "I agree to the rules") |
| **Pick one** | Gives the role and removes the others from the same message | Takes it away |

Pick-one applies to the whole message: setting one emoji to pick-one sets all of that message's emojis to pick-one. Good for colour roles or pronouns.

### Managing them

```
/reactionrole list                              every message with reaction roles, with jump links
/reactionrole remove message:<link> emoji:🥽    stop that emoji giving a role
```

### Safety

MNH refuses roles with **Administrator** or **Manage Server**, so a panel can't be used to hand out admin.

### If clicking does nothing

- MNH's role must be above the role (MNH tells you when you add it, but roles can be moved later).
- MNH needs **Manage Roles**, and **Read Message History** in the channel.
- If the message was deleted and reposted, the reaction roles were on the old message: add them again.
