// Things several events and commands share: template values, roles, level-ups, the mod log.
import { PermissionFlagsBits } from 'discord.js';
import { embed } from './ui.js';
import { fillTemplate, ordinal } from '../core/template.js';
import { COLORS } from '../theme.js';


export function vars(member, extra = {}) {
  return {
    user: `<@${member.id}>`, username: member.user?.username ?? 'someone', displayname: member.displayName ?? member.user?.username,
    server: member.guild.name, count: member.guild.memberCount, countth: ordinal(member.guild.memberCount), ...extra,
  };
}

export async function giveAutoRoles(ctx, member) {
  const target = member.user.bot ? 'bots' : 'humans';
  const roles = ctx.store.q('SELECT role_id FROM auto_roles WHERE guild_id = ? AND target IN (?, \'all\')').all(member.guild.id, target).map((r) => r.role_id)
    .filter((id) => member.guild.roles.cache.has(id));
  if (roles.length) await member.roles.add(roles, 'Auto role');
}

export async function welcome(ctx, member) {
  const w = ctx.store.settings(member.guild.id).welcome;
  if (!w.enabled || member.user.bot) return;
  const ch = w.channelId && member.guild.channels.cache.get(w.channelId);
  if (ch) {
    const e = embed(COLORS.welcome).setAuthor({ name: member.guild.name, iconURL: member.guild.iconURL() || undefined })
      .setTitle(`Welcome, ${member.displayName}!`).setDescription(fillTemplate(w.message, vars(member)))
      .setThumbnail(member.user.displayAvatarURL({ size: 256 })).setFooter({ text: `Member #${member.guild.memberCount}` }).setTimestamp();
    await ch.send({ content: `${member}`, embeds: [e], allowedMentions: { users: [member.id] } });
  }
  if (w.dm && w.dmMessage) await member.send({ embeds: [embed(COLORS.welcome).setDescription(fillTemplate(w.dmMessage, vars(member)))] }).catch(() => {});
}

/** Level reward roles and the VRChat verified role, for someone who (re)joined or levelled up. */
export async function syncRoles(ctx, member) {
  const s = ctx.store.settings(member.guild.id);
  const r = ctx.levels.rank(member.guild.id, member.id);
  const { keep, drop } = ctx.levels.rolesFor(member.guild.id, r.level, s.levels.stackRewards);
  const add = keep.filter((id) => !member.roles.cache.has(id) && member.guild.roles.cache.has(id));
  const remove = drop.filter((id) => member.roles.cache.has(id));
  if (s.vrchat.verifiedRoleId && ctx.linking.link(member.id) && !member.roles.cache.has(s.vrchat.verifiedRoleId)) add.push(s.vrchat.verifiedRoleId);
  if (add.length) await member.roles.add(add, 'MNH roles');
  if (remove.length) await member.roles.remove(remove, 'MNH level roles');
}

/** After a VRChat link or unlink: update roles in every server the person shares with MNH. */
export async function syncEverywhere(ctx, userId) {
  let failed = 0;
  for (const g of ctx.client?.guilds.cache.values() || []) {
    const m = await g.members.fetch(userId).catch(() => null);
    if (m) await syncRoles(ctx, m).catch(() => { failed++; });
  }
  return failed;
}

export async function levelUp(ctx, member, level, fallbackChannel) {
  const s = ctx.store.settings(member.guild.id).levels;
  await syncRoles(ctx, member).catch(() => {});
  if (s.channelId === 'off') return;
  const ch = (s.channelId && member.guild.channels.cache.get(s.channelId)) || fallbackChannel;
  if (!ch?.isTextBased()) return;
  const e = embed(COLORS.level).setDescription('⭐ ' + fillTemplate(s.message, vars(member, { level, xp: ctx.levels.row(member.guild.id, member.id).xp })));
  await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
}

export function modLog(ctx, guild, e) {
  const id = ctx.store.settings(guild.id).logs.channelId;
  const ch = id && guild.channels.cache.get(id);
  if (ch?.isTextBased() && ch.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)) ch.send({ embeds: [e.setTimestamp()], allowedMentions: { parse: [] } }).catch(() => {});
}

