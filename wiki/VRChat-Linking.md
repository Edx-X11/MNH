# VRChat linking

Linking connects your Discord account to your VRChat account, so servers know who's who. It proves the account is yours with a code in your VRChat bio. MNH **never asks for your VRChat password**.

## Link your account

1. Find your VRChat profile link. On [vrchat.com/home](https://vrchat.com/home), open your profile: the address looks like `https://vrchat.com/home/user/usr_1234abcd-…`.
2. In Discord: `/vrchat link account:<your profile link>`.
   You can also give your `usr_` ID, or your display name. If a name matches several people, MNH shows a list to pick from.
3. MNH gives you a code like **`MNH-7QX2-K9PD`**. It is only shown to you.
4. Put the code anywhere in your VRChat **bio** and save it:
   - on the website: [vrchat.com/home](https://vrchat.com/home) → your profile → **Edit Bio**, or
   - in game: **Social → your profile → Edit Bio**.
   It can also go in your status line or one of your bio links.
5. Press **Verify** under MNH's message, or use `/vrchat verify`.
6. Done. You can take the code out of your bio now.

You can do the same on the [[Website]] under **My profile**.

### Good to know

- The code lasts **1 hour**. After that, run `/vrchat link` again for a new one.
- Running `/vrchat link` again for the same account gives the same code (while it lasts), so you won't lose it.
- Capitals, spaces and invisible characters in the bio don't matter.
- To switch to another VRChat account, just `/vrchat link` the new one: verifying it replaces the old link.
- One Discord account links to **one** VRChat account, and each VRChat account can only be linked to one Discord account.
- Linking once works in **every** server with MNH.

## What servers see

- `/vrchat profile user:@someone` shows their linked account: name, picture, trust rank, pronouns, status and bio, and when they joined VRChat. These are public on VRChat already.
- `/rank` and `/userinfo` show the linked name with a link to the profile.

## The verified role

Admins can give linked members a role:

```
/setup vrchat verified-role:@Verified
```

- Members get it as soon as they verify, in every server they share with MNH that has a verified role set.
- It is given back if they leave and rejoin.
- MNH's own role must be above `@Verified` (see [[Permissions]]).

## Unlink

`/vrchat unlink` (or **Unlink** on the website) removes the link. `/privacy delete` removes it too.

The verified role isn't taken away automatically when you unlink; an admin can remove it.

## Problems

| Message | What to do |
| --- | --- |
| *I couldn't find MNH-… in your VRChat bio yet* | Check you saved the bio, wait a few seconds and press Verify again. VRChat can take a moment to update. |
| *That code expired after an hour* | `/vrchat link` again. |
| *That VRChat account is already linked to another Discord account* | If it's yours, unlink it from the other Discord account, or ask the bot owner. |
| *No VRChat account found* | Use your profile link from vrchat.com, which has `usr_` in it. |
| *VRChat linking is not set up on this bot* | The person running MNH hasn't given it a VRChat account. See [Self-hosting](Self-Hosting#2-a-vrchat-account-for-the-bot-optional). |
| *VRChat says the bot is asking too often* | Wait a minute and try again. |

## How it works (for the curious)

MNH logs in to VRChat with its own separate account, and reads your public profile through the VRChat API to look for the code. It asks VRChat gently: one request at a time, at least 1.2 seconds apart, and it remembers profiles for 5 minutes (except when checking a code, which always reads fresh). It stores your VRChat user ID, display name and when you verified. See [[Privacy and data|Privacy-and-Data]].
