# Birthdays, tickets and giveaways

## Birthdays

```
/setup birthdays channel:#general
/birthday set day:14 month:December
```

- `/setup birthdays` turns birthdays on. If you don't pick a role, MNH **makes a 🎂 Birthday role** for you, shown separately in the member list, and puts it just below its own role. If you don't pick a channel, it uses the one you ran the command in.
- On someone's birthday MNH gives them the role and posts one wish in your channel. The next day the role comes off again. It checks every 10 minutes, so it can be up to 10 minutes after midnight.
- Days start at midnight in the server's time zone: `Europe/London` unless you set `timezone:` (any name like `America/New_York` or `Asia/Tokyo`).
- The message can use `{user}` (a mention), `{displayname}`, `{username}` and `{server}`.
- People born on 29 February are celebrated on the 28th in other years.
- Only the **day and month** are saved, never a year, so nobody's age is stored or shown. A birthday is shared by every server the person is in that has birthdays on. `/birthday remove` or **Delete my data** forgets it.
- `/birthday upcoming` shows the next 10 birthdays among the server's members.

## Tickets

```
/setup tickets staff-role:@Staff panel-channel:#help
```

- `/setup tickets` makes a private **🎫 Tickets** category if there isn't one, and posts an **Open a ticket** button. Only staff, admins and MNH can see the category.
- Pressing the button (or `/ticket open`) makes a channel like `ticket-maddie-4` that only that person, the staff role and admins can see. MNH pings them and the staff role there.
- Each person can have one ticket open per server.
- **Close ticket** (or `/ticket close`) can be pressed by the person who opened it or by staff. The channel is deleted 10 seconds later. Openings and closings go to the log channel (`/setup logs`). MNH doesn't keep the ticket's messages.
- `/ticket add user:` lets someone else into a ticket.
- MNH needs **Manage Channels** and **Manage Roles** (to make private channels).

## Giveaways

```
/giveaway start prize:Discord Nitro duration:2d winners:1
```

- Posts the giveaway with an **Enter** button. Press it to enter, press it again to leave. The button shows how many have entered.
- When time's up, MNH picks winners at random (everyone equally likely, nobody twice), edits the post and announces them. MNH checks every 30 seconds.
- `/giveaway end message:<link>` ends one early. `/giveaway reroll message:<link>` picks new winners from people who entered and haven't won yet. Use the giveaway's message link (right-click → **Copy Message Link**).
- Durations: `30m`, `2h`, `1d 12h` and so on, from 1 minute to 30 days.
