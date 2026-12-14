# Frequently asked questions

## What is MNH?

A Discord bot and website for VRChat communities. It links Discord members to their VRChat accounts, gives XP and levels for chatting and voice, welcomes people, gives roles on join or with a click, posts VRChat outages, plays music and helps with moderation. It's free software under the GPL-3.0, so anyone can run their own copy.

## How do I add MNH to my server?

If the home page has **Add MNH to a server**, use that. You need Manage Server in that server.

If it says **Run your own MNH** instead, this copy of MNH is only for its owner's servers. MNH is free software, so you can run your own copy: the [self-hosting guide](https://github.com/Edx-X11/MNH/wiki/Self-Hosting) walks you through it. If you're a member of one of the owner's servers, you can still log in to see your levels and rank and to link VRChat.

## How do I link my VRChat account?

Log in here and open **My profile**, or use `/vrchat link` in Discord. MNH gives you a short code: put it anywhere in your VRChat bio, save, then press **Verify**. You can take the code out again afterwards. The code works for an hour.

## Does MNH need my VRChat password?

No. MNH never asks for your VRChat password. It only reads your public profile to find the code in your bio.

## How do levels work?

Each message gives a little XP, at most once a minute by default. Time in voice gives XP too, while you're with someone else and not deafened. Each server sets its own numbers, and can give roles at certain levels. See your levels on **My profile**, or with `/rank` in Discord.

## Why didn't I get a level-up message?

XP that a moderator gives with `/levels give` or `/levels set-level`, or sets on the dashboard, doesn't post a level-up message. Some servers also turn level-up messages off.

## Who can use the server dashboard?

Anyone with **Manage Server** (or the server owner), in a server that has MNH. Open **Servers** at the top of the page. The dashboard changes the same settings as `/setup` in Discord.

## My server isn't on the Servers page. Why?

- You need Manage Server there.
- MNH needs to be in that server.
- If you joined the server or added MNH after you logged in, log out and log in again so your server list is fresh.

## Can MNH show who's in our VRChat group's instances?

Yes. An admin sets the group and a channel with `/setup vrchat group: instances:` or on the dashboard's **VRChat** page. MNH keeps one post up to date with each open group instance, how many people are in it and a link to join. MNH's VRChat account has to be a member of the group, and only group instances (Group Public, Group+ and Group) show.

## Does MNH do birthdays, tickets and giveaways?

Yes. Members add their birthday with `/birthday set` (day and month only, never a year), and servers that run `/setup birthdays` give them a 🎂 Birthday role and a wish on the day. `/setup tickets` adds an **Open a ticket** button that makes a private channel with staff. `/giveaway start` runs a giveaway with an **Enter** button and picks winners at random.

## How do reaction-role panels work?

Post a message, then use `/reactionrole add` with the message's link (from any channel), an emoji and a role. Members click the emoji to get the role. The dashboard lists every panel under **Role panels**.

## Can MNH play YouTube?

Only if whoever runs that copy of MNH turns it on. On this copy it may be off, in which case radio, SoundCloud and direct links still work.

## What data does MNH keep, and how do I delete it?

The [privacy policy](/privacy) lists everything. On **My profile** you can download your data or delete it. Deleting removes your levels everywhere, your VRChat link, your birthday, giveaway entries, reminders and your login. Moderation warnings stay with the servers that gave them.

## Something's broken. Where do I report it?

Open an issue on [GitHub](https://github.com/Edx-X11/MNH/issues), or tell the moderators of the server you found it in.
