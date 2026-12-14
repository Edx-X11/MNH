// The server dashboard: the same settings as /setup, /autorole and /levels, for people with
// Manage Server. Plain HTML forms (the site runs no scripts), checked on the server every time.
import { esc, page } from './render.js';
import { fillTemplate, ordinal } from '../core/template.js';
import { youtubeAllowed } from '../services/music/sources.js';
import { parseGroupRef } from '../services/groupinstances.js';

// Discord permission bits (the website doesn't load discord.js)
export const PERM = {
  Administrator: 1n << 3n, ManageGuild: 1n << 5n, ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n, EmbedLinks: 1n << 14n, ManageRoles: 1n << 28n,
};
const TEXT_TYPES = new Set([0, 5]); // text and announcement channels
const SNOWFLAKE = /^\d{15,22}$/;

const SECTIONS = [
  ['', 'Overview'], ['welcome', 'Welcome and goodbye'], ['roles', 'Auto roles'], ['levels', 'Levels'],
  ['members', 'Members'], ['vrchat', 'VRChat'], ['logs', 'Logs'], ['music', 'Music'], ['panels', 'Role panels'],
];
const TARGETS = { humans: 'People', bots: 'Bots', all: 'Everyone' };

/** Can this channel take MNH's messages? */
export function canPost(guild, channel) {
  if (!channel || channel.guild?.id !== guild.id || !TEXT_TYPES.has(channel.type)) return false;
  const p = channel.permissionsFor?.(guild.members.me);
  return Boolean(p?.has(PERM.ViewChannel) && p.has(PERM.SendMessages) && p.has(PERM.EmbedLinks));
}

/** A text channel MNH can post in, or a forum where it can start a post. */
export function canPostOrForum(guild, channel) {
  if (channel?.type !== 15) return canPost(guild, channel);
  if (channel.guild?.id !== guild.id) return false;
  const p = channel.permissionsFor?.(guild.members.me);
  return Boolean(p?.has(PERM.ViewChannel) && p.has(PERM.SendMessages) && p.has(PERM.EmbedLinks));
}

/** Why MNH can't give this role out, or null if it can. */
export function roleProblem(guild, role) {
  if (!role) return 'That role doesn\'t exist any more.';
  if (role.managed) return `${role.name} belongs to an integration or bot and can't be given out.`;
  if (role.id === guild.id) return 'That\'s the @everyone role.';
  const me = guild.members.me;
  if (!me?.permissions.has(PERM.ManageRoles)) return 'MNH needs the Manage Roles permission.';
  if (role.position >= me.roles.highest.position) return `Move MNH's role above ${role.name} in Server Settings → Roles, so it can give it out.`;
  return null;
}

const byPosition = (a, b) => (a.rawPosition ?? a.position ?? 0) - (b.rawPosition ?? b.position ?? 0);
const textChannels = (g) => [...g.channels.cache.values()].filter((c) => canPost(g, c)).sort(byPosition);
const givableRoles = (g) => [...g.roles.cache.values()].filter((r) => !roleProblem(g, r)).sort((a, b) => b.position - a.position);
const chanName = (g, id) => { const c = id && g.channels.cache.get(id); return c ? '#' + c.name : null; };
const roleName = (g, id) => { const r = id && g.roles.cache.get(id); return r ? r.name : null; };
const intIn = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };

function duration(sec) {
  const d = Math.floor(sec / 86400); const h = Math.floor((sec % 86400) / 3600); const m = Math.floor((sec % 3600) / 60);
  return d ? `${d} day${d === 1 ? '' : 's'}, ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

export function createDashboard(ctx, { send, redirect, view, errorPage, invite = { url: '/invite', label: 'Add MNH to a server' } }) {
  const { store } = ctx;

  const audit = (guildId, userId, action) => {
    store.q('INSERT INTO dashboard_log (guild_id, user_id, action, at) VALUES (?, ?, ?, ?)').run(guildId, userId, action.slice(0, 300), Date.now());
    store.q('DELETE FROM dashboard_log WHERE guild_id = ? AND id NOT IN (SELECT id FROM dashboard_log WHERE guild_id = ? ORDER BY id DESC LIMIT 100)').run(guildId, guildId);
  };

  /** The server, if MNH is in it and this person has Manage Server there right now. */
  async function access(s, guildId) {
    if (!SNOWFLAKE.test(guildId)) return null;
    const g = ctx.client?.guilds.cache.get(guildId);
    if (!g) return null;
    const m = await g.members.fetch(s.userId).catch(() => null);
    if (!m) return null;
    const ok = g.ownerId === s.userId || m.permissions.has(PERM.ManageGuild) || m.permissions.has(PERM.Administrator);
    return ok ? { g, m } : null;
  }

  // ---- form pieces
  const csrf = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;
  const select = (name, label, options, current, { hint = '' } = {}) => `<label class="field">${esc(label)}<select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(current ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const check = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}" value="on"${on ? ' checked' : ''}> ${esc(label)}</label>`;
  const channelOptions = (g, current, extra = []) => {
    const list = textChannels(g).map((c) => [c.id, '#' + c.name]);
    if (current && SNOWFLAKE.test(current) && !list.some(([id]) => id === current)) list.unshift([current, `${chanName(g, current) || 'deleted channel'} (MNH can't post there)`]);
    return [...extra, ...list];
  };
  const roleOptions = (g, current, extra = []) => {
    const list = givableRoles(g).map((r) => [r.id, r.name]);
    if (current && !list.some(([id]) => id === current)) list.unshift([current, `${roleName(g, current) || 'deleted role'} (MNH can't give it)`]);
    return [...extra, ...list];
  };

  function frame(s, g, section, title, body, { note = '', error = '' } = {}) {
    const base = `/servers/${g.id}`;
    const side = SECTIONS.map(([slug, label]) => `<a href="${base}${slug ? '/' + slug : ''}"${slug === section ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    const msg = error ? `<div class="card notice" role="alert">${esc(error)}</div>` : note ? `<div class="card ok" role="status">${esc(note)}</div>` : '';
    return page({ title: `${title} · ${g.name}`, active: '/servers', user: view(s), wide: true, body: `<div class="dash">
<nav class="side" aria-label="Server settings"><p class="side-server"><a href="/servers">All servers</a><strong>${esc(g.name)}</strong></p>${side}</nav>
<div class="dash-main"><h1>${esc(title)}</h1>${msg}${body}</div></div>` });
  }

  // ---- pages
  function serverList(s, rows) {
    const items = rows.map(({ g }) => `<li><a class="server" href="/servers/${g.id}">${g.iconURL?.() ? `<img src="${esc(g.iconURL({ size: 64, extension: 'png' }))}" alt="" width="40" height="40">` : `<span class="noicon" aria-hidden="true">${esc(g.name.slice(0, 1))}</span>`}<span>${esc(g.name)}</span></a></li>`).join('');
    return page({ title: 'Servers', active: '/servers', user: view(s), body: `<h1>Your servers</h1><p>Servers you share with MNH where you have <strong>Manage Server</strong>. Changes here are the same settings as <code>/setup</code> in Discord.</p>
${items ? `<ul class="servers">${items}</ul>` : '<div class="card"><p>None yet. You need Manage Server in a server that has MNH.</p></div>'}
<p class="muted">Missing one? If you joined it or added MNH after logging in, log out and in again so the list is fresh. <a href="${esc(invite.url)}">${esc(invite.label)}</a>.</p>
${invite.open === false ? `<div class="card notice"><p>This copy of MNH is only for its owner's own servers for now. To use the dashboard with your server, <a href="${esc(invite.selfHost)}">run your own copy of MNH</a>: it's free software, and the guide walks you through it.</p></div>` : ''}` });
  }

  function overview(s, g) {
    const st = store.settings(g.id);
    const vh = ctx.vrchat.health?.() || { configured: ctx.vrchat.configured };
    const vr = !vh.configured ? ['Not set up', 'muted', 'No VRChat account in the bot\'s settings']
      : vh.waiting ? ['Waiting', 's-minor', 'VRChat asked the bot to wait before logging in again']
        : vh.loggedIn ? ['Logged in', 's-operational', 'Linking and online counts work'] : ['Not logged in yet', 's-minor', 'It logs in the first time someone links'];
    const auto = store.q('SELECT COUNT(*) AS n FROM auto_roles WHERE guild_id = ?').get(g.id).n;
    const panels = store.q('SELECT COUNT(DISTINCT message_id) AS n FROM reaction_roles WHERE guild_id = ?').get(g.id).n;
    const rewards = ctx.levels.rewards(g.id).length;
    const ch = (id) => chanName(g, id) || 'no channel';
    const cards = [
      ['welcome', 'Welcome', st.welcome.enabled ? 'On' : 'Off', st.welcome.enabled ? `Posts in ${ch(st.welcome.channelId)}.` : 'No welcome message.', `Goodbye messages are ${st.goodbye.enabled ? 'on' : 'off'}.`],
      ['roles', 'Auto roles', String(auto), auto ? `${auto} role${auto === 1 ? '' : 's'} given on join.` : 'No roles given on join.', ''],
      ['levels', 'Levels', st.levels.enabled ? 'On' : 'Off', st.levels.channelId === 'off' ? 'Level-ups aren\'t posted.' : `Level-ups in ${st.levels.channelId ? ch(st.levels.channelId) : 'the channel they happen in'}.`, `${rewards} level reward${rewards === 1 ? '' : 's'}.`],
      ['vrchat', 'VRChat', st.vrchat.verifiedRoleId ? 'On' : 'Off', st.vrchat.verifiedRoleId ? `Linked members get ${roleName(g, st.vrchat.verifiedRoleId) || 'a deleted role'}.` : 'No role for linked members.', (st.vrchat.statusChannelId ? `Outages post in ${ch(st.vrchat.statusChannelId)}.` : 'No status alerts.') + (st.vrchat.groupId && st.vrchat.instancesChannelId ? ` Live instances of ${st.vrchat.groupName || 'the group'} in ${ch(st.vrchat.instancesChannelId)}.` : '')],
      ['logs', 'Logs', st.logs.channelId ? 'On' : 'Off', st.logs.channelId ? `Posts in ${ch(st.logs.channelId)}.` : 'Nothing is logged.', ''],
      ['music', 'Music', 'On', st.music.djRoleId ? `DJ role: ${roleName(g, st.music.djRoleId) || 'deleted role'}.` : 'Anyone can control music.', `YouTube is ${youtubeAllowed(ctx.cfg.music.youtube, st.music.youtube) ? 'on' : 'off'}.`],
      ['panels', 'Role panels', String(panels), `${panels} reaction-role message${panels === 1 ? '' : 's'}.`, ''],
    ].map(([slug, title, pill, a, b]) => `<div class="card set"><h3>${title} <span class="pill">${esc(pill)}</span></h3><p>${esc(a)}${b ? ' ' + esc(b) : ''}</p><a href="/servers/${g.id}/${slug}">Edit ${title === 'VRChat' ? title : title.toLowerCase()}</a></div>`).join('');
    const log = store.q('SELECT user_id, action, at FROM dashboard_log WHERE guild_id = ? ORDER BY id DESC LIMIT 10').all(g.id);
    const who = (id) => { const m = g.members.cache.get(id); return m ? m.displayName : 'someone'; };
    const ready = ctx.client?.isReady?.() ?? false;
    return frame(s, g, '', g.name, `<p class="muted">How MNH is doing here, and what it's set to do.</p>
<h2>Status</h2><div class="grid4">
<div class="card"><div class="muted">MNH</div><div class="big ${ready ? 's-operational' : 's-major'}">${ready ? 'Online' : 'Offline'}</div><div class="muted">Up for ${esc(duration(Math.floor(process.uptime())))}</div></div>
<div class="card"><div class="muted">VRChat login</div><div class="big ${vr[1]}">${vr[0]}</div><div class="muted">${vr[2]}</div></div>
<div class="card"><div class="muted">Members</div><div class="big">${(g.memberCount ?? 0).toLocaleString('en-GB')}</div><div class="muted">${ctx.levels.count(g.id).toLocaleString('en-GB')} with XP</div></div>
<div class="card"><div class="muted">Servers with MNH</div><div class="big">${(ctx.client?.guilds.cache.size ?? 0).toLocaleString('en-GB')}</div><div class="muted">On this copy of MNH</div></div></div>
<h2>Settings</h2><div class="grid3">${cards}</div>
<h2>Recent dashboard changes</h2><div class="card">${log.length ? `<table><tr><th>When</th><th>Who</th><th>What</th></tr>${log.map((l) => `<tr><td>${esc(new Date(l.at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' }))}</td><td>${esc(who(l.user_id))}</td><td>${esc(l.action)}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing changed here from the dashboard yet.</p>'}</div>`);
  }

  function welcomePage(s, g, m, opts) {
    const st = store.settings(g.id);
    const w = st.welcome; const bye = st.goodbye;
    const preview = fillTemplate(w.message, {
      user: '@' + m.displayName, username: m.user?.username ?? m.displayName, displayname: m.displayName, server: g.name, count: g.memberCount, countth: ordinal(g.memberCount ?? 0),
    }).replace(/\*\*(.+?)\*\*/g, '$1');
    const none = [['', 'Pick a channel']];
    return frame(s, g, 'welcome', 'Welcome and goodbye', `<form method="post" class="card">${csrf(s)}<input type="hidden" name="section" value="welcome">
<h2>Welcome message</h2>${check('enabled', 'Send a welcome message', w.enabled)}
${select('channel', 'Channel', channelOptions(g, w.channelId, none), w.channelId)}
<label class="field">Message<textarea name="message" rows="4" maxlength="1500" required>${esc(w.message)}</textarea><span class="hint">Placeholders: {user} {username} {displayname} {server} {count} {countth}</span></label>
<label class="field">Also send as a DM (leave empty for no DM)<textarea name="dm" rows="2" maxlength="1500">${esc(w.dm ? w.dmMessage : '')}</textarea></label>
<button>Save welcome</button></form>
<div class="card"><h2>Preview</h2><p class="muted">The saved message, filled in for you.</p><div class="discord"><strong>Welcome, ${esc(m.displayName)}!</strong><p>${esc(preview)}</p></div></div>
<form method="post" class="card">${csrf(s)}<input type="hidden" name="section" value="goodbye"><h2>Goodbye message</h2>${check('enabled', 'Post when someone leaves', bye.enabled)}
${select('channel', 'Channel', channelOptions(g, bye.channelId, none), bye.channelId)}
<label class="field">Message<textarea name="message" rows="2" maxlength="1500" required>${esc(bye.message)}</textarea></label><button>Save goodbye</button></form>`, opts);
  }

  function rolesPage(s, g, opts) {
    const rows = store.q('SELECT role_id, target FROM auto_roles WHERE guild_id = ?').all(g.id)
      .map((r) => ({ ...r, name: roleName(g, r.role_id), pos: g.roles.cache.get(r.role_id)?.position ?? -1 })).sort((a, b) => b.pos - a.pos);
    const list = rows.map((r) => `<li><span>${esc(r.name || 'Deleted role')}</span><span class="muted">${TARGETS[r.target] || esc(r.target)}</span>
<form method="post" action="/servers/${g.id}/roles/remove">${csrf(s)}<input type="hidden" name="role" value="${esc(r.role_id)}"><input type="hidden" name="target" value="${esc(r.target)}"><button class="link" aria-label="Remove ${esc(r.name || 'deleted role')}">Remove</button></form></li>`).join('');
    return frame(s, g, 'roles', 'Auto roles', `<div class="card"><p>Given the moment someone joins. MNH can only give roles below its own.</p>
${list ? `<ul class="rows">${list}</ul>` : '<p class="muted">No auto roles yet.</p>'}
<form method="post" action="/servers/${g.id}/roles/add" class="inline">${csrf(s)}${select('role', 'Add a role', roleOptions(g, null, [['', 'Choose a role']]), '')}
${select('target', 'For', Object.entries(TARGETS).map(([v, l]) => [v, l]), 'humans')}<button>Add</button></form></div>`, opts);
  }

  function levelsPage(s, g, opts) {
    const l = store.settings(g.id).levels;
    const rewards = ctx.levels.rewards(g.id).map((r) => `<li><strong>Level ${r.level}</strong><span>${esc(roleName(g, r.role_id) || 'Deleted role')}</span>
<form method="post" action="/servers/${g.id}/levels/reward/remove">${csrf(s)}<input type="hidden" name="role" value="${esc(r.role_id)}"><button class="link">Remove</button></form></li>`).join('');
    const announce = l.channelId === 'off' ? 'off' : l.channelId || '';
    return frame(s, g, 'levels', 'Levels', `<form method="post" class="card">${csrf(s)}<h2>Levelling</h2>${check('enabled', 'Give XP for chatting and voice', l.enabled)}
${select('announce', 'Level-up messages go to', channelOptions(g, l.channelId === 'off' ? null : l.channelId, [['', 'The channel they levelled up in'], ['off', 'Nowhere (don\'t post them)']]), announce)}
<label class="field">Level-up message<input name="message" maxlength="500" required value="${esc(l.message)}"><span class="hint">Placeholders: {user} {level} {xp}</span></label>
<div class="inline"><label class="field">Seconds between XP from messages<input type="number" name="cooldown" min="0" max="3600" required value="${l.cooldownSec}"></label>
<label class="field">XP per minute in voice<input type="number" name="voicexp" min="0" max="50" required value="${l.voiceXpPerMinute}"></label></div>
${check('stack', 'Keep every reward role earned (off: only the highest)', l.stackRewards)}
<p class="hint">Messages give ${l.xpMin}–${l.xpMax} XP. XP from /levels give and /levels set-level doesn't post a level-up message.</p><button>Save levels</button></form>
<div class="card"><h2>Level rewards</h2>${rewards ? `<ul class="rows">${rewards}</ul>` : '<p class="muted">No rewards yet.</p>'}
<form method="post" action="/servers/${g.id}/levels/reward/add" class="inline">${csrf(s)}<label class="field">Level<input type="number" name="level" min="1" max="500" required></label>
${select('role', 'Role', roleOptions(g, null, [['', 'Choose a role']]), '')}<button>Add reward</button></form></div>`, opts);
  }

  async function membersPage(s, g, url, opts) {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 32);
    const per = 25;
    const pageNo = Math.max(0, (Number(url.searchParams.get('page')) || 1) - 1);
    let rows; let members; let total;
    if (q) {
      members = await g.members.fetch({ query: q, limit: 25 }).catch(() => null);
      rows = [...(members?.values() || [])].map((mm) => ({ user_id: mm.id, ...ctx.levels.row(g.id, mm.id) }));
      total = rows.length;
    } else {
      rows = ctx.levels.leaderboard(g.id, per, pageNo * per);
      members = rows.length ? await g.members.fetch({ user: rows.map((r) => r.user_id) }).catch(() => null) : null;
      total = ctx.levels.count(g.id);
    }
    const body = rows.map((r) => {
      const mm = members?.get(r.user_id);
      const link = ctx.linking.link(r.user_id);
      const rank = ctx.levels.rank(g.id, r.user_id);
      return `<tr><td>${esc(mm ? mm.displayName : 'Someone who left')}${mm?.user?.bot ? ' <span class="pill">bot</span>' : ''}</td><td class="num">${rank.level}</td><td class="num">${(r.xp || 0).toLocaleString('en-GB')}</td>
<td>${link ? `<span class="s-operational">Linked</span>: ${esc(link.display_name)}` : '<span class="muted">Not linked</span>'}</td>
<td><form method="post" action="/servers/${g.id}/members/xp" class="mini">${csrf(s)}<input type="hidden" name="user" value="${esc(r.user_id)}"><label><span class="sr">XP for ${esc(mm ? mm.displayName : 'this member')}</span><input type="number" name="xp" min="0" max="100000000" required value="${r.xp || 0}"></label><button>Set XP</button></form></td></tr>`;
    }).join('');
    const pages = Math.max(1, Math.ceil(total / per));
    const nav = q ? '' : `<p>${pageNo > 0 ? `<a href="?page=${pageNo}">Previous</a> · ` : ''}Page ${pageNo + 1} of ${pages}${pageNo + 1 < pages ? ` · <a href="?page=${pageNo + 2}">Next</a>` : ''}</p>`;
    return frame(s, g, 'members', 'Members', `<form method="get" class="inline search"><label class="field">Find a member<input type="search" name="q" value="${esc(q)}" maxlength="32" placeholder="Start of their name"></label><button>Search</button>${q ? ' <a href="?">Clear</a>' : ''}</form>
<div class="card scroll">${rows.length ? `<table><tr><th>Member</th><th class="num">Level</th><th class="num">XP</th><th>VRChat</th><th>Change XP</th></tr>${body}</table>${nav}` : `<p class="muted">${q ? 'No one\'s name starts with that. Try the start of their Discord username or server nickname.' : 'Nobody has XP here yet.'}</p>`}</div>
<p class="hint">Setting XP updates level reward roles straight away. It doesn't post a level-up message. Members link and unlink VRChat themselves.</p>`, opts);
  }

  function vrchatPage(s, g, opts) {
    const v = store.settings(g.id).vrchat;
    const places = [...g.channels.cache.values()].filter((c) => canPostOrForum(g, c)).sort(byPosition).map((c) => [c.id, (c.type === 15 ? '💬 ' : '#') + c.name]);
    if (v.instancesChannelId && !places.some(([id]) => id === v.instancesChannelId)) places.unshift([v.instancesChannelId, `${chanName(g, v.instancesChannelId) || 'deleted channel'} (MNH can't post there)`]);
    return frame(s, g, 'vrchat', 'VRChat', `<form method="post" class="card">${csrf(s)}
${select('role', 'Role for members who link VRChat', roleOptions(g, v.verifiedRoleId, [['', 'No role']]), v.verifiedRoleId || '')}
${select('alerts', 'Post VRChat outages and fixes in', channelOptions(g, v.statusChannelId, [['', 'Nowhere (alerts off)']]), v.statusChannelId || '')}
<h2>Live group instances</h2><p>A post that lists your VRChat group's open instances, with how many people are in each and a link to join. Checked every 3 minutes, and only edited when something changes.</p>
<label class="field">Your VRChat group<input name="group" maxlength="120" value="${esc(v.groupId ? `https://vrchat.com/home/group/${v.groupId}` : '')}" placeholder="https://vrc.group/ABC.1234"><span class="hint">Its link, its code (like RBI.1836) or its grp_ ID.${v.groupName ? ` Now: ${esc(v.groupName)}.` : ''} MNH's VRChat account must be a member of the group.</span></label>
${select('instances', 'Keep the live list in', [['', 'Nowhere (off)'], ...places], v.instancesChannelId || '')}
<p class="hint">In a forum channel, MNH starts one post and keeps it up to date.</p>
<button>Save VRChat</button></form>${ctx.vrchat.configured ? '' : '<div class="card notice"><p>Linking is off on this copy of MNH: the bot owner hasn\'t given it a VRChat account. Status alerts still work.</p></div>'}`, opts);
  }

  function logsPage(s, g, opts) {
    const id = store.settings(g.id).logs.channelId;
    return frame(s, g, 'logs', 'Logs', `<form method="post" class="card">${csrf(s)}<p>Joins, leaves, deleted and edited messages, and moderation actions.</p>
${select('channel', 'Log channel', channelOptions(g, id, [['', 'Nowhere (logs off)']]), id || '')}
<p class="hint">${ctx.cfg.logMessageContent ? 'Logs include the text of deleted and edited messages.' : 'The text of deleted and edited messages is off for this copy of MNH (LOG_MESSAGE_CONTENT).'}</p><button>Save logs</button></form>`, opts);
  }

  function musicPage(s, g, opts) {
    const mu = store.settings(g.id).music;
    const yt = ctx.cfg.music.youtube
      ? check('youtube', 'Allow YouTube in this server', mu.youtube !== false)
      : '<p class="hint">YouTube is off for every server on this copy of MNH.</p>';
    return frame(s, g, 'music', 'Music', `<form method="post" class="card">${csrf(s)}
${select('dj', 'DJ role (only they and admins can skip, stop and change the queue)', roleOptions(g, mu.djRoleId, [['', 'Anyone can control music']]), mu.djRoleId || '')}
${yt}<button>Save music</button></form>`, opts);
  }

  function panelsPage(s, g) {
    const rows = store.q('SELECT channel_id, message_id, emoji, role_id, mode FROM reaction_roles WHERE guild_id = ? ORDER BY message_id').all(g.id);
    const byMsg = new Map();
    for (const r of rows) { if (!byMsg.has(r.message_id)) byMsg.set(r.message_id, []); byMsg.get(r.message_id).push(r); }
    const cards = [...byMsg.entries()].map(([id, list]) => `<div class="card"><h3><a href="https://discord.com/channels/${g.id}/${list[0].channel_id}/${id}">Message in ${esc(chanName(g, list[0].channel_id) || 'a deleted channel')}</a> <span class="pill">${list[0].mode === 'unique' ? 'Pick one' : 'Pick any'}</span></h3>
<ul class="rows">${list.map((r) => `<li><span>${esc(/^\d+$/.test(r.emoji) ? `custom emoji ${r.emoji}` : r.emoji)}</span><span>${esc(roleName(g, r.role_id) || 'Deleted role')}</span></li>`).join('')}</ul></div>`).join('');
    return frame(s, g, 'panels', 'Role panels', `<p>Reaction-role messages. To add or change them, use <code>/reactionrole add</code> in Discord with the message link.</p>${cards || '<div class="card"><p class="muted">No role panels yet.</p></div>'}`);
  }

  const RENDER = { welcome: welcomePage, roles: rolesPage, levels: levelsPage, vrchat: vrchatPage, logs: logsPage, music: musicPage };

  // ---- saving: returns { note } or throws a message for the person
  class Problem extends Error {}
  const needChannel = (g, id, what) => {
    if (!id) return null;
    const c = g.channels.cache.get(id);
    if (!canPost(g, c)) throw new Problem(`MNH can't post in that ${what} channel: give it View Channel, Send Messages and Embed Links there, or pick another.`);
    return c.id;
  };
  const needRole = (g, id, { admin = false } = {}) => {
    const r = g.roles.cache.get(id);
    const p = roleProblem(g, r);
    if (p) throw new Problem(p);
    if (admin && r.permissions?.has(PERM.Administrator)) throw new Problem(`${r.name} has Administrator, so MNH won't give it out automatically.`);
    return r;
  };

  async function save(s, g, m, action, form) {
    const on = (k) => form[k] === 'on';
    if (action === 'welcome') {
      const section = form.section === 'goodbye' ? 'goodbye' : 'welcome';
      const message = String(form.message || '').trim().slice(0, 1500);
      if (!message) throw new Problem('The message can\'t be empty.');
      const channelId = needChannel(g, form.channel, section);
      if (on('enabled') && !channelId) throw new Problem(`Pick a channel for ${section} messages, or turn them off.`);
      const patch = { enabled: on('enabled'), channelId, message };
      if (section === 'welcome') { const dm = String(form.dm || '').trim().slice(0, 1500); patch.dm = Boolean(dm); patch.dmMessage = dm; }
      store.updateSettings(g.id, section, patch);
      return `${section === 'welcome' ? 'Welcome' : 'Goodbye'} messages ${patch.enabled ? `on in ${chanName(g, channelId)}` : 'off'}`;
    }
    if (action === 'roles/add') {
      const r = needRole(g, form.role, { admin: true });
      const target = TARGETS[form.target] ? form.target : 'humans';
      store.q('INSERT OR IGNORE INTO auto_roles (guild_id, role_id, target) VALUES (?, ?, ?)').run(g.id, r.id, target);
      return `Auto role ${r.name} added for ${TARGETS[target].toLowerCase()}`;
    }
    if (action === 'roles/remove') {
      if (!SNOWFLAKE.test(form.role || '')) throw new Problem('That role isn\'t in the list.');
      store.q('DELETE FROM auto_roles WHERE guild_id = ? AND role_id = ? AND target = ?').run(g.id, form.role, TARGETS[form.target] ? form.target : 'humans');
      return `Auto role ${roleName(g, form.role) || 'deleted role'} removed`;
    }
    if (action === 'levels') {
      const message = String(form.message || '').trim().slice(0, 500);
      if (!message) throw new Problem('The level-up message can\'t be empty.');
      const cooldown = intIn(form.cooldown, 0, 3600); const voice = intIn(form.voicexp, 0, 50);
      if (cooldown == null) throw new Problem('Seconds between XP must be a whole number from 0 to 3600.');
      if (voice == null) throw new Problem('Voice XP must be a whole number from 0 to 50.');
      const channelId = form.announce === 'off' ? 'off' : needChannel(g, form.announce, 'level-up');
      store.updateSettings(g.id, 'levels', { enabled: on('enabled'), channelId, message, cooldownSec: cooldown, voiceXpPerMinute: voice, stackRewards: on('stack') });
      return `Levels ${on('enabled') ? 'on' : 'off'}`;
    }
    if (action === 'levels/reward/add') {
      const level = intIn(form.level, 1, 500);
      if (level == null) throw new Problem('The level must be a whole number from 1 to 500.');
      const r = needRole(g, form.role);
      ctx.levels.addReward(g.id, level, r.id);
      return `Level ${level} now gives ${r.name}`;
    }
    if (action === 'levels/reward/remove') {
      if (!SNOWFLAKE.test(form.role || '')) throw new Problem('That reward isn\'t in the list.');
      ctx.levels.removeReward(g.id, form.role);
      return `Level reward ${roleName(g, form.role) || 'deleted role'} removed`;
    }
    if (action === 'members/xp') {
      if (!SNOWFLAKE.test(form.user || '')) throw new Problem('That member isn\'t in the list.');
      const xp = intIn(form.xp, 0, 100_000_000);
      if (xp == null) throw new Problem('XP must be a whole number from 0 to 100,000,000.');
      const target = await g.members.fetch(form.user).catch(() => null);
      if (!target && !ctx.levels.row(g.id, form.user).xp) throw new Problem('That person isn\'t in this server.');
      ctx.levels.setXp(g.id, form.user, xp);
      if (target) {
        try { const { syncRoles } = await import('../bot/helpers.js'); await syncRoles(ctx, target); } catch { /* roles catch up on their next message */ }
      }
      return `XP for ${target ? target.displayName : 'a former member'} set to ${xp.toLocaleString('en-GB')}`;
    }
    if (action === 'vrchat') {
      const role = form.role ? needRole(g, form.role) : null;
      const alerts = needChannel(g, form.alerts, 'status alert');
      const patch = { verifiedRoleId: role?.id || null, statusChannelId: alerts };
      if (form.instances) {
        const c = g.channels.cache.get(form.instances);
        if (!canPostOrForum(g, c)) throw new Problem('MNH can\'t post in that channel: give it View Channel, Send Messages and Embed Links there, or pick another.');
        patch.instancesChannelId = c.id;
      } else patch.instancesChannelId = null;
      const text = String(form.group || '').trim();
      const now = store.settings(g.id).vrchat;
      if (!text) { patch.groupId = null; patch.groupName = null; } else {
        const ref = parseGroupRef(text);
        if (!ref) throw new Problem('That isn\'t a VRChat group link, code (like RBI.1836) or grp_ ID.');
        if (ref.id !== now.groupId) {
          if (!ctx.vrchat.configured || !ctx.vrchat.findGroup) throw new Problem('VRChat isn\'t set up on this copy of MNH, so it can\'t read group instances.');
          let found;
          try { found = await ctx.vrchat.findGroup(ref); } catch (e) { throw new Problem(e.message || 'VRChat didn\'t answer. Try again in a minute.'); }
          if (!found?.id) throw new Problem('VRChat doesn\'t know that group. Check the link or code.');
          patch.groupId = found.id; patch.groupName = String(found.name || '').slice(0, 80) || null;
        }
      }
      if (patch.instancesChannelId && !(patch.groupId ?? now.groupId)) throw new Problem('Add your VRChat group too, so MNH knows whose instances to list.');
      store.updateSettings(g.id, 'vrchat', patch);
      const v = store.settings(g.id).vrchat;
      return `VRChat role ${role ? role.name : 'off'}, alerts ${alerts ? chanName(g, alerts) : 'off'}, live instances ${v.instancesChannelId ? `for ${v.groupName || 'the group'} in ${chanName(g, v.instancesChannelId)}` : 'off'}`;
    }
    if (action === 'logs') {
      const id = needChannel(g, form.channel, 'log');
      store.updateSettings(g.id, 'logs', { channelId: id });
      return id ? `Logs to ${chanName(g, id)}` : 'Logs off';
    }
    if (action === 'music') {
      const dj = form.dj ? needRole(g, form.dj) : null;
      const patch = { djRoleId: dj?.id || null };
      if (ctx.cfg.music.youtube) patch.youtube = on('youtube');
      store.updateSettings(g.id, 'music', patch);
      return `DJ role ${dj ? dj.name : 'off'}`;
    }
    return null;
  }

  const pageFor = (action) => action.split('/')[0];

  /** Handles /servers and everything under it. Returns false when the path isn't the dashboard's. */
  async function handle(req, res, url, s, form) {
    const p = url.pathname;
    if (p !== '/servers' && !p.startsWith('/servers/')) return false;
    if (!s) { redirect(res, '/login'); return true; }
    if (p === '/servers' && req.method === 'GET') {
      const rows = (await Promise.all((s.guilds || []).map((id) => access(s, id)))).filter(Boolean);
      send(res, 200, serverList(s, rows));
      return true;
    }
    const mm = p.match(/^\/servers\/(\d{15,22})(?:\/([a-z/]+))?$/);
    if (!mm) { errorPage(res, s, 404, 'There\'s no page here.'); return true; }
    const a = await access(s, mm[1]);
    if (!a) { errorPage(res, s, 404, 'That isn\'t a server where you have Manage Server and MNH is a member.'); return true; }
    const { g, m } = a;
    const section = mm[2] || '';
    if (req.method === 'GET') {
      const note = url.searchParams.get('saved') === '1' ? 'Saved.' : '';
      if (!section) { send(res, 200, overview(s, g)); return true; }
      if (section === 'members') { send(res, 200, await membersPage(s, g, url, { note })); return true; }
      if (section === 'panels') { send(res, 200, panelsPage(s, g)); return true; }
      if (section === 'welcome') { send(res, 200, welcomePage(s, g, m, { note })); return true; }
      if (RENDER[section]) { send(res, 200, RENDER[section](s, g, { note })); return true; }
      errorPage(res, s, 404, 'There\'s no page here.');
      return true;
    }
    // POST (the CSRF token was already checked)
    try {
      const done = await save(s, g, m, section, form);
      if (done == null) { errorPage(res, s, 404, 'There\'s no page here.'); return true; }
      audit(g.id, s.userId, done);
      redirect(res, `/servers/${g.id}/${pageFor(section)}?saved=1`);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      const back = pageFor(section);
      const opts = { error: e.message };
      const html = back === 'members' ? await membersPage(s, g, url, opts) : back === 'welcome' ? welcomePage(s, g, m, opts) : RENDER[back](s, g, opts);
      send(res, 400, html);
    }
    return true;
  }

  return { handle };
}
