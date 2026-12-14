// Birthdays, support tickets and giveaways.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { embed, respond, replyOk, replyFail, roleProblem, parseDuration, ts, EPHEMERAL } from '../ui.js';
import { COLORS } from '../../theme.js';
import { modLog } from '../helpers.js';
import { MONTHS, validDate, formatBirthday, todayIn } from '../../core/birthdays.js';
import { ticketChannelName } from '../../core/tickets.js';

const P = PermissionFlagsBits;
const MEMBER_PERMS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks];

// ------------------------------------------------------------------ tickets (shared with /setup tickets)

export function ticketPanel() {
  const e = embed(COLORS.accent).setTitle('🎫 Need to talk to staff?')
    .setDescription('Press **Open a ticket** to get a private channel with the staff team. Only you and staff can see it.\n\nFor reports, questions, appeals or anything you\'d rather not say in public.');
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tkt:open').setLabel('Open a ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary));
  return { embeds: [e], components: [row] };
}

/** Makes the private Tickets category (staff and MNH can see it, nobody else). */
export async function makeTicketCategory(guild, staffRoleId) {
  const overwrites = [
    { id: guild.id, deny: [P.ViewChannel] },
    { id: guild.members.me.id, allow: [...MEMBER_PERMS, P.ManageChannels] },
  ];
  if (staffRoleId) overwrites.push({ id: staffRoleId, allow: MEMBER_PERMS });
  return guild.channels.create({ name: '🎫 Tickets', type: ChannelType.GuildCategory, permissionOverwrites: overwrites, reason: 'MNH tickets' });
}

const isStaff = (member, staffRoleId) => member.permissions.has(P.ManageGuild) || member.permissions.has(P.ManageChannels) || (staffRoleId && member.roles.cache.has(staffRoleId));

async function openTicket(i, ctx) {
  const t = ctx.store.settings(i.guildId).tickets;
  const category = t.categoryId && i.guild.channels.cache.get(t.categoryId);
  if (!category) return replyFail(i, 'Tickets aren\'t set up here yet. Ask an admin to run `/setup tickets`.');
  const open = ctx.tickets.openFor(i.guildId, i.user.id);
  if (open && i.guild.channels.cache.has(open.channel_id)) return replyFail(i, `You already have a ticket open: <#${open.channel_id}>`);
  if (open) ctx.tickets.close(open.channel_id, 'missing');
  await i.deferReply({ flags: EPHEMERAL });
  const id = ctx.tickets.nextId();
  const overwrites = [
    { id: i.guild.id, deny: [P.ViewChannel] },
    { id: i.user.id, allow: MEMBER_PERMS },
    { id: i.guild.members.me.id, allow: [...MEMBER_PERMS, P.ManageChannels] },
  ];
  if (t.staffRoleId && i.guild.roles.cache.has(t.staffRoleId)) overwrites.push({ id: t.staffRoleId, allow: MEMBER_PERMS });
  const channel = await i.guild.channels.create({
    name: ticketChannelName(i.user.username, id), type: ChannelType.GuildText, parent: category.id,
    topic: `Ticket #${id} for ${i.user.username}. Press Close ticket when it's sorted.`, permissionOverwrites: overwrites, reason: `Ticket #${id}`,
  });
  ctx.tickets.open(i.guildId, i.user.id, channel.id);
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tkt:close').setLabel('Close ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger));
  const e = embed(COLORS.accent).setTitle(`🎫 Ticket #${id}`).setDescription('Tell us what\'s up and a member of staff will be with you soon. Anyone here can press **Close ticket** when it\'s sorted.');
  await channel.send({ content: `${i.user}${t.staffRoleId ? ` <@&${t.staffRoleId}>` : ''}`, embeds: [e], components: [row], allowedMentions: { users: [i.user.id], roles: t.staffRoleId ? [t.staffRoleId] : [] } });
  modLog(ctx, i.guild, embed(COLORS.info).setTitle('Ticket opened').setDescription(`${i.user} opened <#${channel.id}> (ticket #${id}).`));
  return respond(i, `Your ticket is open: <#${channel.id}>`, { ephemeral: true });
}

async function closeTicket(i, ctx) {
  const row = ctx.tickets.byChannel(i.channelId);
  if (!row || row.closed_at) return replyFail(i, 'This isn\'t an open ticket.');
  const t = ctx.store.settings(i.guildId).tickets;
  if (row.user_id !== i.user.id && !isStaff(i.member, t.staffRoleId)) return replyFail(i, 'Only the person who opened it, or staff, can close it.');
  ctx.tickets.close(i.channelId, i.user.id);
  await respond(i, { embeds: [embed(COLORS.warning).setDescription(`🔒 Closed by ${i.user}. This channel is deleted in 10 seconds.`)] });
  modLog(ctx, i.guild, embed(COLORS.info).setTitle('Ticket closed').setDescription(`Ticket #${row.id} (opened by <@${row.user_id}>) was closed by ${i.user}.`));
  const ch = i.channel;
  setTimeout(() => ch.delete(`Ticket #${row.id} closed`).catch(() => {}), 10000);
}

// ------------------------------------------------------------------ giveaways

function giveawayMessage(g, count) {
  const e = embed(COLORS.accent).setTitle(`🎉 ${g.prize}`)
    .setDescription(g.ended
      ? (g.winner_ids.length ? `**Winner${g.winner_ids.length === 1 ? '' : 's'}:** ${g.winner_ids.map((u) => `<@${u}>`).join(', ')}` : 'Nobody entered, so there\'s no winner.')
      : `Press **Enter** to join. Press it again to leave.\n\nEnds ${ts(g.ends_at)} (${ts(g.ends_at, 'f')})\n**${g.winners}** winner${g.winners === 1 ? '' : 's'} · hosted by <@${g.host_id}>`)
    .setFooter({ text: `${count} ${count === 1 ? 'entry' : 'entries'}${g.ended ? ' · ended' : ''}` });
  const components = g.ended ? [] : [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`gwy:enter:${g.id}`).setLabel(`Enter (${count})`).setEmoji('🎉').setStyle(ButtonStyle.Primary))];
  return { embeds: [e], components, allowedMentions: { parse: [] } };
}

/** Ends a giveaway: edits its message and announces the winners. Used by /giveaway end and the timer. */
export async function finishGiveaway(ctx, id) {
  const winners = ctx.giveaways.end(id);
  if (!winners) return null;
  const g = ctx.giveaways.get(id);
  const ch = await ctx.client.channels.fetch(g.channel_id).catch(() => null);
  if (!ch?.isTextBased()) return winners;
  const msg = g.message_id && (await ch.messages.fetch(g.message_id).catch(() => null));
  if (msg) await msg.edit(giveawayMessage(g, ctx.giveaways.count(id))).catch(() => {});
  const text = winners.length ? `🎉 Congratulations ${winners.map((u) => `<@${u}>`).join(', ')}! You won **${g.prize}**.` : `Nobody entered the giveaway for **${g.prize}**.`;
  await ch.send({ content: text, allowedMentions: { users: winners }, ...(msg ? { reply: { messageReference: msg.id, failIfNotExists: false } } : {}) }).catch(() => {});
  return winners;
}

/** "https://discord.com/channels/g/c/m" or a message ID → the giveaway in this server. */
function findGiveaway(ctx, guildId, text) {
  const id = String(text || '').match(/(\d{15,22})\s*$/)?.[1];
  return id ? ctx.giveaways.byMessage(guildId, id) : null;
}

export const commands = [
  {
    data: new SlashCommandBuilder().setName('birthday').setDescription('Your birthday: day and month only')
      .addSubcommand((s) => s.setName('set').setDescription('Set your birthday (no year, so nobody sees your age)')
        .addIntegerOption((o) => o.setName('day').setDescription('Day').setRequired(true).setMinValue(1).setMaxValue(31))
        .addIntegerOption((o) => o.setName('month').setDescription('Month').setRequired(true).addChoices(...MONTHS.map((m, n) => ({ name: m, value: n + 1 })))))
      .addSubcommand((s) => s.setName('remove').setDescription('Forget your birthday'))
      .addSubcommand((s) => s.setName('show').setDescription('See a birthday').addUserOption((o) => o.setName('user').setDescription('Who (default: you)')))
      .addSubcommand((s) => s.setName('upcoming').setDescription('The next birthdays in this server')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      if (sub === 'set') {
        const day = i.options.getInteger('day'); const month = i.options.getInteger('month');
        if (!validDate(month, day)) return replyFail(i, `${MONTHS[month - 1]} doesn't have a day ${day}.`);
        ctx.birthdays.set(i.user.id, month, day);
        return replyOk(i, `Saved: **${formatBirthday(month, day)}**. Servers with birthdays turned on will celebrate it. \`/birthday remove\` forgets it.`);
      }
      if (sub === 'remove') { ctx.birthdays.remove(i.user.id); return replyOk(i, 'Your birthday is forgotten.'); }
      if (sub === 'show') {
        const u = i.options.getUser('user') || i.user;
        const b = ctx.birthdays.get(u.id);
        return respond(i, b ? `🎂 ${u.id === i.user.id ? 'Your' : `${u}'s`} birthday is **${formatBirthday(b.month, b.day)}**.` : `${u.id === i.user.id ? 'You haven\'t' : `${u} hasn't`} set a birthday. (\`/birthday set\`)`, { ephemeral: true });
      }
      const tz = ctx.store.settings(i.guildId).birthdays.timezone;
      const members = await i.guild.members.fetch().catch(() => i.guild.members.cache);
      const list = ctx.birthdays.upcoming([...members.keys()], todayIn(tz), 10);
      const lines = list.map((r) => `🎂 <@${r.user_id}>: **${formatBirthday(r.month, r.day)}** ${r.days === 0 ? '(today!)' : r.days === 1 ? '(tomorrow)' : `(in ${r.days} days)`}`);
      return respond(i, { embeds: [embed(COLORS.accent).setTitle('Upcoming birthdays').setDescription(lines.join('\n') || 'Nobody here has set a birthday yet. `/birthday set`')] }, { ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder().setName('ticket').setDescription('Private support tickets')
      .addSubcommand((s) => s.setName('open').setDescription('Open a private ticket with staff'))
      .addSubcommand((s) => s.setName('close').setDescription('Close this ticket'))
      .addSubcommand((s) => s.setName('add').setDescription('Add someone to this ticket (staff)').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)))
      .addSubcommand((s) => s.setName('panel').setDescription('Post the Open a ticket button here (staff)')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      if (sub === 'open') return openTicket(i, ctx);
      if (sub === 'close') return closeTicket(i, ctx);
      const t = ctx.store.settings(i.guildId).tickets;
      if (!isStaff(i.member, t.staffRoleId)) return replyFail(i, 'That\'s for staff.');
      if (sub === 'panel') {
        if (!t.categoryId) return replyFail(i, 'Run `/setup tickets` first: it makes the Tickets category and posts this for you.');
        await i.channel.send(ticketPanel());
        return replyOk(i, 'Posted.');
      }
      const row = ctx.tickets.byChannel(i.channelId);
      if (!row || row.closed_at) return replyFail(i, 'Use this inside an open ticket.');
      const u = i.options.getUser('user');
      await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, EmbedLinks: true });
      return respond(i, { content: `${u} was added to this ticket by ${i.user}.`, allowedMentions: { users: [u.id] } });
    },
  },
  {
    data: new SlashCommandBuilder().setName('giveaway').setDescription('Giveaways with an Enter button')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand((s) => s.setName('start').setDescription('Start a giveaway')
        .addStringOption((o) => o.setName('prize').setDescription('What they win').setRequired(true).setMaxLength(200))
        .addStringOption((o) => o.setName('duration').setDescription('How long, like 1h, 2d or 1d 12h').setRequired(true).setMaxLength(20))
        .addIntegerOption((o) => o.setName('winners').setDescription('How many winners (default 1)').setMinValue(1).setMaxValue(20))
        .addChannelOption((o) => o.setName('channel').setDescription('Where (default: here)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
      .addSubcommand((s) => s.setName('end').setDescription('End a giveaway now').addStringOption((o) => o.setName('message').setDescription('The giveaway\'s message link').setRequired(true)))
      .addSubcommand((s) => s.setName('reroll').setDescription('Pick new winners from the other entries')
        .addStringOption((o) => o.setName('message').setDescription('The giveaway\'s message link').setRequired(true))
        .addIntegerOption((o) => o.setName('winners').setDescription('How many new winners (default 1)').setMinValue(1).setMaxValue(20)))
      .addSubcommand((s) => s.setName('list').setDescription('Giveaways still running here')),
    async execute(i, ctx) {
      const sub = i.options.getSubcommand();
      if (sub === 'start') {
        const ms = parseDuration(i.options.getString('duration'));
        if (!ms || ms < 60000 || ms > 30 * 86400000) return replyFail(i, 'Give a duration from 1 minute to 30 days, like `30m`, `2h` or `1d 12h`.');
        const ch = i.options.getChannel('channel') || i.channel;
        const perms = ch.permissionsFor(i.guild.members.me);
        if (!perms?.has(P.ViewChannel) || !perms.has(P.SendMessages) || !perms.has(P.EmbedLinks)) return replyFail(i, `I can't post in ${ch}.`);
        const id = ctx.giveaways.create({ guildId: i.guildId, channelId: ch.id, hostId: i.user.id, prize: i.options.getString('prize'), winners: i.options.getInteger('winners') || 1, endsAt: Date.now() + ms });
        const msg = await ch.send(giveawayMessage(ctx.giveaways.get(id), 0));
        ctx.giveaways.setMessage(id, msg.id);
        return replyOk(i, `Giveaway started in ${ch}. It ends ${ts(Date.now() + ms)}.`);
      }
      if (sub === 'list') {
        const list = ctx.giveaways.open(i.guildId);
        const lines = list.map((g) => `🎉 **${g.prize}** in <#${g.channel_id}>: ends ${ts(g.ends_at)}, ${ctx.giveaways.count(g.id)} entries`);
        return respond(i, { embeds: [embed(COLORS.accent).setTitle('Running giveaways').setDescription(lines.join('\n') || 'None right now.')] }, { ephemeral: true });
      }
      const g = findGiveaway(ctx, i.guildId, i.options.getString('message'));
      if (!g) return replyFail(i, 'I can\'t find that giveaway. Use its message link (right-click → Copy Message Link).');
      if (sub === 'end') {
        if (g.ended) return replyFail(i, 'That giveaway has already ended. Use `/giveaway reroll` for new winners.');
        await i.deferReply({ flags: EPHEMERAL });
        const w = await finishGiveaway(ctx, g.id);
        return respond(i, `Ended. ${w?.length ? `Winners: ${w.map((u) => `<@${u}>`).join(', ')}` : 'Nobody entered.'}`, { ephemeral: true });
      }
      if (!g.ended) return replyFail(i, 'That giveaway is still running. End it first with `/giveaway end`.');
      const w = ctx.giveaways.reroll(g.id, i.options.getInteger('winners') || 1);
      if (!w.length) return replyFail(i, 'Everyone who entered has already won.');
      return respond(i, { content: `🎉 New winner${w.length === 1 ? '' : 's'} for **${g.prize}**: ${w.map((u) => `<@${u}>`).join(', ')}! Congratulations!`, allowedMentions: { users: w } });
    },
  },
];

export const components = {
  async tkt(i, ctx) {
    const action = i.customId.split(':')[1];
    if (action === 'open') return openTicket(i, ctx);
    if (action === 'close') return closeTicket(i, ctx);
  },
  async gwy(i, ctx) {
    const id = Number(i.customId.split(':')[2]);
    const g = ctx.giveaways.get(id);
    if (!g || g.guild_id !== i.guildId) return replyFail(i, 'That giveaway doesn\'t exist any more.');
    if (g.ended || g.ends_at <= Date.now()) return replyFail(i, 'That giveaway has ended.');
    const inNow = ctx.giveaways.toggle(id, i.user.id);
    await i.message.edit(giveawayMessage(g, ctx.giveaways.count(id))).catch(() => {});
    return respond(i, inNow ? `🎉 You're in the giveaway for **${g.prize}**. Good luck!` : 'You left the giveaway.', { ephemeral: true });
  },
};

