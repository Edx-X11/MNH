// Shared look for MNH's replies: E_DX Rose colours, short clear messages.
import { EmbedBuilder, MessageFlags } from 'discord.js';
import { COLORS } from '../theme.js';

export const EPHEMERAL = MessageFlags.Ephemeral;

export function embed(color = COLORS.accent) {
  return new EmbedBuilder().setColor(color);
}

export const ok = (text, title) => embed(COLORS.success).setDescription('✅ ' + text).setTitle(title || null);
export const fail = (text) => embed(COLORS.error).setDescription('⚠️ ' + text);
export const info = (text, title) => embed(COLORS.info).setDescription(text).setTitle(title || null);

/** Replies (or follows up / edits) whatever state the interaction is in. */
export async function respond(interaction, payload, { ephemeral = false } = {}) {
  const p = typeof payload === 'string' ? { content: payload } : payload;
  const opts = { allowedMentions: { parse: [] }, ...p, ...(ephemeral ? { flags: EPHEMERAL } : {}) };
  if (interaction.deferred && !interaction.replied) { delete opts.flags; return interaction.editReply(opts); }
  if (interaction.replied) return interaction.followUp(opts);
  return interaction.reply(opts);
}

export const replyOk = (i, text, title) => respond(i, { embeds: [ok(text, title)] }, { ephemeral: true });
export const replyFail = (i, text) => respond(i, { embeds: [fail(text)] }, { ephemeral: true });

export const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;

/** "1h 30m" / "45m" / "2d" style durations → milliseconds (or null). */
export function parseDuration(text) {
  const re = /(\d+)\s*(w|d|h|m|s)/gi;
  let ms = 0, m, any = false;
  const unit = { w: 604800000, d: 86400000, h: 3600000, m: 60000, s: 1000 };
  while ((m = re.exec(String(text)))) { ms += Number(m[1]) * unit[m[2].toLowerCase()]; any = true; }
  return any ? ms : null;
}

/** "https://discord.com/channels/g/c/m" or a bare id → { channelId, messageId }. */
export function parseMessageLink(text, fallbackChannelId) {
  const m = String(text).match(/channels\/(\d+|@me)\/(\d+)\/(\d+)/);
  if (m) return { guildId: m[1], channelId: m[2], messageId: m[3] };
  if (/^\d{15,22}$/.test(String(text).trim())) return { channelId: fallbackChannelId, messageId: String(text).trim() };
  return null;
}

/** Can the bot manage this role (below the bot's highest role, not managed by an integration)? */
export function roleProblem(guild, role) {
  if (!role) return 'That role doesn\'t exist.';
  if (role.managed) return `**${role.name}** belongs to an integration or bot and can't be given out.`;
  if (role.id === guild.id) return 'That\'s the @everyone role.';
  const me = guild.members.me;
  if (!me?.permissions.has('ManageRoles')) return 'I need the **Manage Roles** permission.';
  if (role.position >= me.roles.highest.position) return `Move my role above **${role.name}** in Server Settings → Roles, so I can give it out.`;
  return null;
}
