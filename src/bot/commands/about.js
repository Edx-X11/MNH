import { SlashCommandBuilder } from 'discord.js';
import { embed, respond } from '../ui.js';
import { COLORS } from '../../theme.js';

const GROUPS = [
  ['⭐ Levels', '`/rank` `/leaderboard` · admins: `/levels`'],
  ['🌐 VRChat', '`/vrchat link` `/vrchat verify` `/vrchat profile` `/vrchat status` `/vrchat players` `/vrchat unlink`'],
  ['🎵 Music', '`/play` `/radio` `/queue` `/nowplaying` `/skip` `/pause` `/resume` `/stop` `/volume` `/loop` `/shuffle` `/remove` `/leave`'],
  ['🎭 Roles', '`/reactionrole` (click-an-emoji roles) · `/autorole` (roles on join)'],
  ['🎉 Community', '`/birthday set` `/birthday upcoming` · `/ticket open` · admins: `/giveaway`'],
  ['🛡️ Moderation', '`/warn` `/warnings` `/clearwarns` `/timeout` `/untimeout` `/kick` `/ban` `/unban` `/purge` `/slowmode`'],
  ['🔧 Setup', '`/setup welcome` `/setup goodbye` `/setup logs` `/setup levels` `/setup vrchat` `/setup music` `/setup birthdays` `/setup tickets` `/setup show`'],
  ['🧰 Utility', '`/serverinfo` `/userinfo` `/avatar` `/remind` `/privacy` `/ping` `/about`'],
];

export const commands = [
  {
    data: new SlashCommandBuilder().setName('help').setDescription('Everything MNH can do'),
    guildOnly: false,
    async execute(i, ctx) {
      const e = embed(COLORS.accent).setTitle('MNH · competing in the multiverse')
        .setDescription(`A bot for VRChat communities.${ctx.cfg.web.enabled ? ` Website: ${ctx.cfg.web.publicUrl}` : ''}`)
        .addFields(GROUPS.map(([name, value]) => ({ name, value })));
      return respond(i, { embeds: [e] }, { ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder().setName('ping').setDescription('How quickly MNH is answering'),
    guildOnly: false,
    async execute(i) {
      const t = Date.now();
      await i.deferReply({ flags: 64 });
      return i.editReply({ embeds: [embed(COLORS.success).setDescription(`🏓 Round trip **${Date.now() - t} ms** · gateway **${Math.round(i.client.ws.ping)} ms**`)] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('about').setDescription('About MNH'),
    guildOnly: false,
    async execute(i, ctx) {
      const up = Math.floor(process.uptime());
      const e = embed(COLORS.accent).setTitle('MNH').setThumbnail(i.client.user.displayAvatarURL())
        .setDescription('A Discord bot and web app by **etworks.xyz**, made for VRChat communities. Themed with E_DX Rose.')
        .addFields(
          { name: 'Servers', value: String(i.client.guilds.cache.size), inline: true },
          { name: 'Uptime', value: `${Math.floor(up / 86400)}d ${Math.floor((up % 86400) / 3600)}h ${Math.floor((up % 3600) / 60)}m`, inline: true },
          { name: 'Privacy', value: '`/privacy` shows and deletes your data.', inline: true },
        );
      if (ctx.cfg.web.enabled) e.setURL(ctx.cfg.web.publicUrl);
      return respond(i, { embeds: [e] }, { ephemeral: true });
    },
  },
];
