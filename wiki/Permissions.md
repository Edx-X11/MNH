# Permissions

## What MNH needs

The invite link asks for these. If you untick one, only the features in its row stop working.

| Permission | Used for |
| --- | --- |
| View Channels, Send Messages, Embed Links, Read Message History | Everything: replies, welcome messages, logs, level-ups, status alerts. |
| Add Reactions, Use External Emojis | Reaction-role panels (MNH adds the first reaction so people can click it). |
| Manage Roles | Auto roles, reaction roles, level roles, the VRChat verified role. |
| Manage Messages | `/purge`, and removing reactions when a reaction role is deleted or a pick-one panel swaps roles. |
| Manage Channels | `/slowmode`. |
| Timeout Members | `/timeout` and `/untimeout`. |
| Kick Members | `/kick`. |
| Ban Members | `/ban`, `/unban`. |
| Connect, Speak | Music. |

MNH does **not** ask for Administrator, and it refuses to hand out roles that have Administrator or Manage Server, by reaction or on join.

## Role order

Discord's rule: a bot can only manage roles, and act on members, **below its own highest role**.

- Every role MNH gives (auto, reaction, level, verified) must be below MNH's role.
- `/timeout`, `/kick` and `/ban` only work on members whose highest role is below MNH's, and below yours (unless you own the server).
- Nobody can act on the server owner.

## Privileged intents

These are switched on in the [Developer Portal](https://discord.com/developers/applications) by whoever runs the bot, not by server admins.

| Intent | Needed? | Why |
| --- | --- | --- |
| Server Members | **Yes** | Welcome and goodbye messages, auto roles, giving level roles back to returning members. |
| Message Content | No (optional) | Only if `LOG_MESSAGE_CONTENT=true`: shows the text of deleted and edited messages in the log channel. Levels don't need it. |
| Presence | No | Not used. |

## Who can use which command

Admin commands have a default permission (see [[Commands]]). Server owners can change any command in **Server Settings → Integrations → MNH**: allow or block it for roles, members or channels.
