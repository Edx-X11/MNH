# Moderation and logs

## Warnings

```
/warn user:@someone reason:"Spamming in #general"
/warnings user:@someone
/clearwarns user:@someone id:12      ← one warning, by its #number
/clearwarns user:@someone            ← all of them
```

- The member gets a DM with the reason (if their DMs are open).
- The reply shows how many warnings they have now.
- `/warnings` lists their last 25 with dates and who gave them. Only you see it.
- Warnings belong to the server: a member deleting their own data with `/privacy delete` doesn't remove them (see [[Privacy and data|Privacy-and-Data]]).

## Timeouts, kicks and bans

```
/timeout user:@someone for:30m reason:"Cool off"
/untimeout user:@someone
/kick user:@someone reason:"…"
/ban user:@someone reason:"…" delete-days:1
/unban user-id:123456789012345678
```

- **Timeouts** last 5 seconds to 28 days: `90s`, `30m`, `1h 30m`, `2d`, `1w`.
- **Bans** work on people who aren't in the server too (paste their user ID into `user`). `delete-days` removes up to 7 days of their messages.
- Members are DM'd before a kick or ban, while MNH can still reach them.
- MNH won't act on: you, itself, the server owner, or anyone whose highest role is equal to or above yours or MNH's.

## Cleaning up

```
/purge count:50
/purge count:100 from:@spammer
/slowmode delay:10s
/slowmode delay:0
```

- `/purge` looks at the last 100 messages and deletes up to `count` of them (only those from `from`, if given). Discord doesn't allow bulk-deleting messages older than 14 days; MNH tells you if some were skipped.
- `/slowmode` goes up to 6 hours.

## The log channel

```
/setup logs channel:#mod-log
/setup logs                        ← turns logs off
```

Make the channel private to moderators. MNH logs:

| Event | Shows |
| --- | --- |
| Member joined | Who, account age, ID |
| Member left | Who, ID |
| Member banned | Who, reason (also bans made outside MNH) |
| Message deleted | Author and channel; the text if the bot owner turned on message content (see below) |
| Message edited | Before and after, with a jump link (only with message content on) |
| Warning, timeout, kick, ban, unban, purge made with MNH | Who, by whom, reason, and details like the timeout end or how many messages were purged |

### Message text in logs

By default MNH doesn't read message content, so deleted-message logs say *content not available* and edits aren't logged. The person running MNH can turn it on with `LOG_MESSAGE_CONTENT=true` and the **Message Content** intent (see [[Configuration]]). MNH still never stores message text: it only posts it into your log channel.

Log messages never ping anyone.
