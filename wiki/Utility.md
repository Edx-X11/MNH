# Utility

## /serverinfo

The server's owner, member count, creation date, number of channels and roles, boosts and boost tier, icon and banner.

## /userinfo

`/userinfo user:@someone` (or yourself): when their account was made and when they joined, their level and XP here, their linked VRChat account, and their roles (top 20, highest first).

## /avatar

`/avatar user:@someone` shows their avatar at full size. Works in DMs with MNH too.

## /remind

```
/remind in:20m about:"Take the pizza out"
/remind in:1d 6h about:"Event in the VRChat world" private:true
```

- From 1 minute to 1 year.
- Posted in the same channel with a ping, or in your DMs with `private:true` (or if you used it in a DM).
- If the channel is gone, it goes to your DMs instead.
- Up to 25 waiting reminders per person.
- Reminders survive the bot restarting. If MNH was offline when one was due, it's sent as soon as MNH is back.

## /help, /ping, /about

- `/help`: every command, grouped.
- `/ping`: how quickly MNH is answering.
- `/about`: what MNH is, how many servers it's in, how long it's been running.

## /privacy

See [[Privacy and data|Privacy-and-Data]].
