# Getting started

This page takes a server from "just invited" to "fully set up" in about ten minutes. You need the **Manage Server** permission for the `/setup` commands, and **Manage Roles** for the role commands.

## 1. Invite MNH

Use the **Add MNH to a server** button on the bot's website (or `/invite` on it). If the website says **Run your own MNH** instead, that copy of MNH is only for its owner's servers: follow [[Self-Hosting]] to run your own. The invite asks for the permissions listed on [[Permissions]]. You can untick some, but the features that need them will stop working.

## 2. Move MNH's role up

Discord only lets a bot give or take roles that are **below its own highest role**.

1. **Server Settings → Roles**.
2. Drag the **MNH** role above every role it should hand out: auto roles, reaction roles, level roles and the VRChat verified role.
3. If you'll use `/timeout`, `/kick` or `/ban`, MNH's role must also be above the people it acts on.

MNH checks this when you set a role up and tells you if its role is too low.

## 3. Welcome new members

```
/setup welcome channel:#welcome enabled:true
/setup welcome test:true
```

The test sends a welcome for you, so you can see how it looks. Change the text with `message:`. See [[Welcome and goodbye|Welcome-and-Goodbye]] for placeholders like `{user}` and `{countth}`.

## 4. Roles on join

```
/autorole add role:@Member
```

Bots can get their own role: `/autorole add role:@Bots for:Bots`. See [[Roles]].

## 5. A click-an-emoji role panel

```
/reactionrole panel title:"Pick your platform" description:"Click to get a role. Click again to remove it."
```

MNH posts the panel and replies with its link. Then add emojis:

```
/reactionrole add message:<the link> emoji:🥽 role:@PC VR
/reactionrole add message:<the link> emoji:🖥️ role:@Desktop
/reactionrole add message:<the link> emoji:📱 role:@Quest
```

The panel lists its roles automatically.

## 6. Levels

Levels are **on** from the start. To post level-ups in one channel and add a reward role:

```
/setup levels announce:#level-ups
/levels reward-add level:5 role:@Regular
/levels reward-add level:20 role:@Veteran
```

See [[Levels and XP|Levels-and-XP]].

## 7. VRChat

```
/setup vrchat verified-role:@Verified status-alerts:#vrchat-status
```

Members who link with `/vrchat link` get `@Verified`, and outages from status.vrchat.com are posted in `#vrchat-status`. See [[VRChat linking|VRChat-Linking]] and [[VRChat status and players|VRChat-Status-and-Players]].

## 8. A log channel

```
/setup logs channel:#mod-log
```

Make the channel private to moderators first. See [[Moderation and logs|Moderation-and-Logs]].

## 9. Music (optional)

Anyone in a voice channel can `/play`. To let only a DJ role skip and stop other people's songs:

```
/setup music dj-role:@DJ
```

See [[Music]].

## 10. Check it all

```
/setup show
```

shows every setting for the server in one place.

## Who sees which commands

Admin commands (`/setup`, `/levels`, `/autorole`, `/reactionrole` and the moderation commands) are hidden from people without the matching permission. To change that, go to **Server Settings → Integrations → MNH**, where you can allow or deny each command for roles, members and channels.
