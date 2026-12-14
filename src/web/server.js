// MNH website: "Log in with Discord", your levels and VRChat link, server leaderboards,
// VRChat status with player charts, and the privacy pages. Plain node:http, no framework.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../config.js';
import { logger } from '../log.js';
import { esc, page, lineChart, markdown } from './render.js';
import { progressBar } from '../core/levels.js';
import { componentIcon, humanStatus, STATUS_URL } from '../services/vrcstatus.js';
import { STEAMDB_CHART, fmt } from '../services/players.js';
import { profileUrl, VRChatError } from '../services/vrchat.js';
import { createDashboard } from './dashboard.js';

const log = logger('web');
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const SESSION_DAYS = 14;
const TYPES = { '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
// Permissions MNH asks for when invited: see the wiki page Permissions.
export const INVITE_PERMISSIONS = '1099783564374';
export const SELF_HOST_URL = 'https://github.com/Edx-X11/MNH/wiki/Self-Hosting';

const sign = (secret, v) => crypto.createHmac('sha256', secret).update(v).digest('base64url');
export function signed(secret, value) { return `${value}.${sign(secret, value)}`; }
export function unsign(secret, token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;
  const value = token.slice(0, dot); const mac = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(sign(secret, value));
  return mac.length === want.length && crypto.timingSafeEqual(mac, want) ? value : null;
}
export function parseCookies(h = '') {
  const out = {};
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}

async function readForm(req, limit = 4096) {
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > limit) throw Object.assign(new Error('Too big'), { status: 413 }); }
  return Object.fromEntries(new URLSearchParams(body));
}

/** The FAQ's questions (## headings) and answers, as schema.org Question items for search results. */
export function faqEntities(md) {
  const out = [];
  for (const block of md.split(/^## /m).slice(1)) {
    const [q, ...rest] = block.split('\n');
    const text = rest.join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '').replace(/^\s*-\s+/gm, '').replace(/\s+/g, ' ').trim();
    if (q.trim() && text) out.push({ '@type': 'Question', name: q.trim(), acceptedAnswer: { '@type': 'Answer', text } });
  }
  return out;
}

export function createWeb(ctx, { fetchImpl = globalThis.fetch } = {}) {
  const { cfg, store } = ctx;
  const secret = cfg.web.sessionSecret;
  const secure = cfg.web.publicUrl.startsWith('https://');
  const redirectUri = `${cfg.web.publicUrl}/auth/callback`;
  // with Public Bot off in the Developer Portal, only the owner can invite MNH: offer the self-hosting guide instead
  const inviteUrl = cfg.web.publicInvite ? `https://discord.com/oauth2/authorize?client_id=${cfg.discord.clientId}&scope=bot+applications.commands&permissions=${INVITE_PERMISSIONS}` : SELF_HOST_URL;
  const inviteLabel = cfg.web.publicInvite ? 'Add MNH to a server' : 'Run your own MNH';

  // pages search engines may index, and how they connect to the rest of etworks.xyz
  const PUBLIC_PAGES = {
    '/': 'MNH\'s website: link your VRChat account, see your levels, manage your server\'s MNH settings, and follow VRChat\'s status and player numbers.',
    '/status': 'VRChat\'s live status from status.vrchat.com, with incidents, maintenance and player counts on Steam and VRChat for 24 hours or 7 days.',
    '/faq': 'Answers about MNH, the Discord bot for VRChat communities: linking VRChat, levels, the server dashboard, role panels, music and your data.',
    '/privacy': 'What MNH, the Discord bot for VRChat communities, stores about you, why, for how long, and how to download or delete it.',
    '/terms': 'The terms for using MNH, the Discord bot and website for VRChat communities.',
  };
  const ME = { '@type': 'Person', '@id': 'https://maddie.etworks.xyz/#me', name: 'Maddie/Matta (E_DX)', url: 'https://maddie.etworks.xyz/' };
  const APP = { '@id': 'https://mnh.etworks.xyz/#app' };
  // E_DX's own copy publishes the same policies on mnh.etworks.xyz: point search engines there, so there's one copy of each
  const official = cfg.web.publicUrl.replace(/\/$/, '') === 'https://dash.mnh.etworks.xyz';
  const ELSEWHERE = official ? { '/privacy': 'https://mnh.etworks.xyz/privacy.html', '/terms': 'https://mnh.etworks.xyz/terms.html' } : {};
  const seo = (path, jsonld) => ({ base: cfg.web.publicUrl, path, description: PUBLIC_PAGES[path], jsonld, canonical: ELSEWHERE[path] });
  const webPage = (path, name, extra = {}) => ({
    '@context': 'https://schema.org', '@type': 'WebPage', '@id': `${cfg.web.publicUrl}${path}#page`, url: cfg.web.publicUrl + path, name, description: PUBLIC_PAGES[path],
    inLanguage: 'en-GB', isPartOf: { '@type': 'WebSite', '@id': `${cfg.web.publicUrl}/#site`, name: 'MNH', url: cfg.web.publicUrl + '/', publisher: ME }, about: APP, author: ME, ...extra,
  });

  const cookie = (name, value, maxAge) => `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

  function session(req) {
    const id = unsign(secret, parseCookies(req.headers.cookie).mnh_sid);
    if (!id) return null;
    const row = store.q('SELECT * FROM web_sessions WHERE id = ? AND expires_at > ?').get(id, Date.now());
    return row ? { id, userId: row.user_id, ...JSON.parse(row.data) } : null;
  }

  // Rose Dawn (light) or E_DX Rose (dark), picked with the theme link: kept in a cookie, so no script is needed
  const themeOf = (req) => { const t = parseCookies(req.headers.cookie).mnh_theme; return t === 'light' || t === 'dark' ? t : null; };
  function send(res, status, html, headers = {}) {
    if (res.mnhTheme && typeof html === 'string') html = html.replace('<html lang="en-GB">', `<html lang="en-GB" data-theme="${res.mnhTheme}">`);
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self'; script-src 'none'; form-action 'self' https://discord.com; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store', ...headers,
    });
    res.end(html);
  }
  const redirect = (res, to, headers = {}) => { res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', ...headers }); res.end(); };
  const view = (s) => s && { name: s.name, avatar: s.avatar, csrf: s.csrf };
  const errorPage = (res, s, status, text) => send(res, status, page({ title: 'Oops', user: view(s), body: `<h1>${status === 404 ? 'Not found' : 'Something went wrong'}</h1><div class="card notice">${esc(text)}</div><p><a href="/">Back home</a></p>` }));
  const checkCsrf = (s, form) => s && form.csrf && crypto.timingSafeEqual(Buffer.from(String(form.csrf).padEnd(64).slice(0, 64)), Buffer.from(s.csrf.padEnd(64).slice(0, 64)));

  const dashboard = createDashboard(ctx, { send, redirect, view, errorPage, invite: { url: '/invite', label: inviteLabel, open: cfg.web.publicInvite, selfHost: SELF_HOST_URL } });

  // ------------------------------------------------------------------ pages
  function statusBlock() {
    const s = ctx.status.current;
    if (!s) return '<p class="muted">Waiting for the first check of status.vrchat.com…</p>';
    const groups = new Map();
    for (const c of s.components) { const g = c.group || 'VRChat'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
    let h = `<p class="stat s-${esc(s.indicator)}">${esc(s.description)}</p>`;
    for (const inc of s.incidents) h += `<div class="card notice"><strong><a href="${esc(inc.url)}">${esc(inc.name)}</a></strong> <span class="pill">${esc(humanStatus(inc.status))}</span><p>${esc(inc.update.slice(0, 400))}</p></div>`;
    for (const m of s.maintenance) h += `<div class="card"><strong><a href="${esc(m.url)}">🛠️ ${esc(m.name)}</a></strong> <span class="pill">${esc(humanStatus(m.status))}</span> <span class="muted">${esc(new Date(m.scheduledFor).toUTCString())}</span></div>`;
    h += '<div class="grid2">';
    for (const [g, list] of groups) h += `<div class="card"><h3>${esc(g)}</h3><table>${list.map((c) => `<tr><td>${componentIcon(c.status)} ${esc(c.name)}</td><td class="num s-${esc(c.status)}">${esc(humanStatus(c.status))}</td></tr>`).join('')}</table></div>`;
    return h + `</div><p class="muted">From <a href="${STATUS_URL}">status.vrchat.com</a>, checked every 2 minutes.</p>`;
  }

  function playersBlock(range) {
    const ms = range === 'week' ? 7 * 86400000 : 86400000;
    const buckets = range === 'week' ? 168 : 96;
    const latest = ctx.players.latest();
    const peaks = ctx.players.peaks();
    const labels = range === 'week' ? ['7 days ago', '', '', '', '', '', 'now'] : ['24 h ago', '18 h', '12 h', '6 h', 'now'];
    const chart = lineChart([
      { label: 'On Steam (SteamVR + desktop)', values: ctx.players.series(ms, buckets, 'steam'), cls: 'steam' },
      { label: 'Online on VRChat (all platforms)', values: ctx.players.series(ms, buckets, 'vrchat_online'), cls: 'online' },
    ], { labels });
    return `<div class="grid2"><div class="card"><div class="muted">On Steam now</div><div class="stat">${fmt(latest?.steam)}</div><div class="muted">24 h peak ${fmt(peaks.steam.day?.v)} · 7 day ${fmt(peaks.steam.week?.v)}</div></div>
<div class="card"><div class="muted">Online on VRChat now</div><div class="stat">${fmt(latest?.vrchat_online)}</div><div class="muted">24 h peak ${fmt(peaks.online.day?.v)} · 7 day ${fmt(peaks.online.week?.v)}</div></div></div>
<div class="card"><p><a href="/status?range=day"${range !== 'week' ? ' aria-current="page"' : ''}>24 hours</a> · <a href="/status?range=week"${range === 'week' ? ' aria-current="page"' : ''}>7 days</a></p>${chart}
<p class="muted">Steam numbers from the Steam Web API. Full history: <a href="${STEAMDB_CHART}">SteamDB charts</a>.</p></div>`;
  }

  function home(s) {
    const n = ctx.client?.guilds.cache.size ?? 0;
    return page({ title: 'Home', active: '/', user: view(s), seo: seo('/', webPage('/', 'MNH')), body: `<h1>MNH</h1><p>A Discord bot for VRChat communities, <em>competing in the multiverse</em>: link your VRChat account, earn levels, get roles with a click, follow VRChat's status and play music together.</p>
<p><a class="button" href="${esc(inviteUrl)}">${inviteLabel}</a> ${s ? '<a class="button" href="/me">My profile</a> <a class="button" href="/servers">Manage a server</a>' : '<a class="button" href="/login">Log in with Discord</a>'}</p>
<div class="grid2"><div class="card"><h3>🔗 VRChat linking</h3><p>Prove which VRChat account is yours with a code in your bio. Servers can give linked members a role.</p></div>
<div class="card"><h3>⭐ Levels</h3><p>XP for chatting and hanging out in voice, rank cards, leaderboards and level-up roles.</p></div>
<div class="card"><h3>🎭 Roles</h3><p>Welcome messages, roles on join, and click-an-emoji role panels.</p></div>
<div class="card"><h3>🎵 Music</h3><p>Radio, SoundCloud and links in voice chat, with a queue and buttons.</p></div></div>
${cfg.web.publicInvite ? '' : `<div class="card notice"><p>This copy of MNH is only for its owner's own servers for now, so it can't be added to other servers. Are you a member of one of them? <a href="/login">Log in with Discord</a> to see your levels and rank, and to link your VRChat account. Want MNH in your own server? It's free software: <a href="${SELF_HOST_URL}">run your own copy</a>.</p></div>`}
<h2>VRChat right now</h2>${playersBlock('day')}<p class="muted">In ${n.toLocaleString('en-GB')} server${n === 1 ? '' : 's'}.</p>` });
  }

  async function me(s) {
    const link = ctx.linking.link(s.userId);
    const pending = !link && ctx.linking.pending(s.userId);
    let vr;
    if (link) vr = `<div class="card ok"><h3>VRChat</h3><p>Linked to <a href="${esc(profileUrl(link.vrc_user_id))}">${esc(link.display_name)}</a> since ${esc(new Date(link.verified_at).toLocaleDateString('en-GB'))}.</p>
<form method="post" action="/me/vrchat/unlink"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button class="danger">Unlink</button></form></div>`;
    else if (pending) vr = `<div class="card notice"><h3>VRChat: one more step</h3><p>Put <code>${esc(pending.code)}</code> anywhere in the bio of <strong>${esc(pending.display_name)}</strong> (on <a href="https://vrchat.com/home">vrchat.com/home</a> or in game), save it, then press Verify. You can take it out again afterwards. The code works for an hour.</p>
<form method="post" action="/me/vrchat/verify"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button>Verify</button></form></div>`;
    else vr = `<div class="card"><h3>VRChat</h3>${ctx.vrchat.configured ? `<form method="post" action="/me/vrchat/start"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p><label>Your VRChat profile link or display name<br><input name="account" required maxlength="200" placeholder="https://vrchat.com/home/user/usr_…" size="48"></label></p><button>Link</button></form>` : '<p class="muted">VRChat linking isn\'t set up on this bot.</p>'}</div>`;

    const rows = [];
    for (const gid of s.guilds || []) {
      const g = ctx.client?.guilds.cache.get(gid);
      if (!g) continue;
      const r = ctx.levels.rank(gid, s.userId);
      rows.push(`<tr><td><a href="/leaderboard/${g.id}">${esc(g.name)}</a></td><td class="num">${r.level}</td><td class="progress"><progress max="100" value="${Math.round((r.into / r.needed) * 100)}" aria-label="Progress to the next level">${Math.round((r.into / r.needed) * 100)}%</progress></td><td class="num">${r.xp ? '#' + r.rank : '–'}</td></tr>`);
    }
    return page({ title: 'My profile', active: '/me', user: view(s), body: `<h1>Hi ${esc(s.name)}</h1>${vr}
<div class="card"><h3>Your levels</h3>${rows.length ? `<table><tr><th>Server</th><th class="num">Level</th><th>Progress</th><th class="num">Rank</th></tr>${rows.join('')}</table>` : '<p class="muted">You aren\'t in any server with MNH yet (or log in again to refresh your server list).</p>'}</div>
<div class="card"><h3>Your data</h3><p><a class="button" href="/me/export">Download my data</a></p>
<form method="post" action="/me/delete"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p>Delete your levels everywhere, your VRChat link, your birthday, giveaway entries, reminders and this login. Moderation warnings stay with the servers that gave them.</p><label><input type="checkbox" name="sure" value="yes" required> I understand this can't be undone</label> <button class="danger">Delete my data</button></form></div>` });
  }

  async function leaderboard(s, guildId, pageNo) {
    const g = ctx.client?.guilds.cache.get(guildId);
    if (!g || !(s.guilds || []).includes(guildId)) return null;
    const per = 25;
    const rows = ctx.levels.leaderboard(guildId, per, pageNo * per);
    const members = rows.length ? await g.members.fetch({ user: rows.map((r) => r.user_id) }).catch(() => null) : null;
    const total = ctx.levels.count(guildId);
    const body = rows.map((r, n) => {
      const m = members?.get(r.user_id);
      const name = m ? m.displayName : 'Someone who left';
      const av = m ? `<img class="avatar" src="${esc(m.displayAvatarURL({ size: 64, extension: 'png' }))}" alt="">` : '';
      return `<tr><td class="num">${pageNo * per + n + 1}</td><td>${av}${esc(name)}</td><td class="num">${r.level}</td><td class="num">${r.xp.toLocaleString('en-GB')}</td></tr>`;
    }).join('');
    const pages = Math.max(1, Math.ceil(total / per));
    const nav = `<p>${pageNo > 0 ? `<a href="?page=${pageNo}">← Previous</a> ` : ''}Page ${pageNo + 1} of ${pages}${pageNo + 1 < pages ? ` <a href="?page=${pageNo + 2}">Next →</a>` : ''}</p>`;
    return page({ title: `${g.name} leaderboard`, user: view(s), body: `<h1>${esc(g.name)}</h1><div class="card">${rows.length ? `<table><tr><th class="num">#</th><th>Member</th><th class="num">Level</th><th class="num">XP</th></tr>${body}</table>${nav}` : '<p class="muted">Nobody has XP here yet.</p>'}</div>` });
  }

  function doc(file, title, s) {
    const md = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const where = '/' + title.toLowerCase();
    const ld = where === '/faq' ? webPage(where, title, { '@type': ['WebPage', 'FAQPage'], mainEntity: faqEntities(md) }) : webPage(where, title);
    return page({ title, active: where, user: view(s), seo: seo(where, ld), body: `<div class="card">${markdown(md)}</div>` });
  }

  async function afterVerify(userId) {
    if (!ctx.client) return;
    const { syncEverywhere } = await import('../bot/helpers.js');
    await syncEverywhere(ctx, userId);
  }

  // ------------------------------------------------------------------ routing
  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const s = session(req);
    res.mnhTheme = themeOf(req);

    // the theme links: light, dark, or auto (follow the device), then back to the page they were on
    if (req.method === 'GET' && p === '/theme') {
      const set = url.searchParams.get('set');
      const ref = (() => { try { const r = new URL(req.headers.referer || '/', 'http://x'); return r.host === (req.headers.host || r.host) ? r.pathname + r.search : '/'; } catch { return '/'; } })();
      const back = ref.startsWith('/') && !ref.startsWith('//') && !ref.startsWith('/theme') ? ref : '/';
      if (set === 'light' || set === 'dark') return redirect(res, back, { 'Set-Cookie': cookie('mnh_theme', set, 365 * 86400) });
      return redirect(res, back, { 'Set-Cookie': cookie('mnh_theme', '', 0) });
    }

    if (req.method === 'GET' && p.startsWith('/static/')) {
      const file = path.join(PUBLIC, path.basename(p));
      if (!fs.existsSync(file)) return errorPage(res, s, 404, 'No such file.');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(file).pipe(res);
    }
    if (req.method === 'GET' && p === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      return res.end(['User-agent: *', 'Allow: /', ...['/me', '/servers', '/leaderboard/', '/login', '/auth/', '/logout', '/theme', '/invite', '/api/', '/healthz'].map((d) => `Disallow: ${d}`), '', `Sitemap: ${cfg.web.publicUrl}/sitemap.xml`, ''].join('\n'));
    }
    if (req.method === 'GET' && p === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(PUBLIC_PAGES).filter((u) => !ELSEWHERE[u]).map((u) => `  <url><loc>${esc(cfg.web.publicUrl + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
    }
    if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex' }); return res.end(JSON.stringify({ ok: true, discord: ctx.client?.isReady() ?? false, guilds: ctx.client?.guilds.cache.size ?? 0 })); }
    if (p === '/api/status.json') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60', 'X-Robots-Tag': 'noindex' });
      return res.end(JSON.stringify({ status: ctx.status.current, players: ctx.players.latest() }));
    }

    if (p === '/servers' || p.startsWith('/servers/')) {
      let form = {};
      if (req.method === 'POST') {
        form = await readForm(req, 8192);
        if (!s || !checkCsrf(s, form)) return errorPage(res, s, 403, 'Your session expired. Please log in again.');
      } else if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET, POST' }); return res.end(); }
      return dashboard.handle(req, res, url, s, form);
    }

    if (req.method === 'GET') {
      if (p === '/') return send(res, 200, home(s));
      if (p === '/faq') return send(res, 200, doc('faq.md', 'FAQ', s));
      if (p === '/status') return send(res, 200, page({ title: 'VRChat status', active: '/status', user: view(s), seo: url.searchParams.has('range') ? null : seo('/status', webPage('/status', 'VRChat status')), body: `<h1>VRChat status</h1>${statusBlock()}<h2>Players</h2>${playersBlock(url.searchParams.get('range'))}` }));
      if (p === '/privacy') return send(res, 200, doc('privacy-policy.md', 'Privacy', s));
      if (p === '/terms') return send(res, 200, doc('terms-of-service.md', 'Terms', s));
      if (p === '/invite') return redirect(res, inviteUrl);
      if (p === '/login') {
        const state = crypto.randomBytes(16).toString('base64url');
        const q = new URLSearchParams({ client_id: cfg.discord.clientId, response_type: 'code', redirect_uri: redirectUri, scope: 'identify guilds', state, prompt: 'none' });
        return redirect(res, `https://discord.com/oauth2/authorize?${q}`, { 'Set-Cookie': cookie('mnh_state', signed(secret, state), 600) });
      }
      if (p === '/auth/callback') {
        const want = unsign(secret, parseCookies(req.headers.cookie).mnh_state);
        const code = url.searchParams.get('code');
        if (!want || !code || url.searchParams.get('state') !== want) return errorPage(res, s, 400, 'That login link expired or didn\'t come from here. Please try logging in again.');
        const tok = await fetchImpl('https://discord.com/api/v10/oauth2/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: cfg.discord.clientId, client_secret: cfg.discord.clientSecret, grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
        }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!tok?.access_token) return errorPage(res, s, 502, 'Discord didn\'t accept the login. Please try again.');
        const auth = { Authorization: `Bearer ${tok.access_token}` };
        const [user, guilds] = await Promise.all([
          fetchImpl('https://discord.com/api/v10/users/@me', { headers: auth }).then((r) => (r.ok ? r.json() : null)),
          fetchImpl('https://discord.com/api/v10/users/@me/guilds', { headers: auth }).then((r) => (r.ok ? r.json() : [])),
        ]).catch(() => [null, []]);
        if (!user?.id) return errorPage(res, s, 502, 'Couldn\'t read your Discord profile. Please try again.');
        // the access token isn't kept: only what the pages show
        const data = {
          name: user.global_name || user.username,
          avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64` : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`,
          guilds: (Array.isArray(guilds) ? guilds : []).map((g) => g.id).filter((id) => ctx.client?.guilds.cache.has(id)),
          csrf: crypto.randomBytes(24).toString('base64url'),
        };
        const id = crypto.randomBytes(24).toString('base64url');
        store.q('DELETE FROM web_sessions WHERE expires_at < ?').run(Date.now());
        store.q('INSERT INTO web_sessions (id, user_id, data, expires_at) VALUES (?, ?, ?, ?)').run(id, user.id, JSON.stringify(data), Date.now() + SESSION_DAYS * 86400000);
        return redirect(res, '/me', { 'Set-Cookie': [cookie('mnh_sid', signed(secret, id), SESSION_DAYS * 86400), cookie('mnh_state', '', 0)] });
      }
      if (!s && (p === '/me' || p === '/me/export' || p.startsWith('/leaderboard/'))) return redirect(res, '/login');
      if (p === '/me') return send(res, 200, await me(s));
      if (p === '/me/export') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="mnh-my-data.json"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
        return res.end(JSON.stringify({ discordUserId: s.userId, exportedAt: new Date().toISOString(), ...store.exportUser(s.userId) }, null, 2));
      }
      const lb = p.match(/^\/leaderboard\/(\d{15,22})$/);
      if (lb) {
        const html = await leaderboard(s, lb[1], Math.max(0, (Number(url.searchParams.get('page')) || 1) - 1));
        return html ? send(res, 200, html) : errorPage(res, s, 404, 'That server isn\'t one you share with MNH.');
      }
      return errorPage(res, s, 404, 'There\'s no page here.');
    }

    if (req.method === 'POST') {
      const form = await readForm(req);
      if (!s || !checkCsrf(s, form)) return errorPage(res, s, 403, 'Your session expired. Please log in again.');
      if (p === '/logout') { store.q('DELETE FROM web_sessions WHERE id = ?').run(s.id); return redirect(res, '/', { 'Set-Cookie': cookie('mnh_sid', '', 0) }); }
      if (p === '/me/delete') {
        if (form.sure !== 'yes') return redirect(res, '/me');
        store.deleteUser(s.userId);
        await afterVerify(s.userId);
        return redirect(res, '/', { 'Set-Cookie': cookie('mnh_sid', '', 0) });
      }
      if (p === '/me/vrchat/unlink') { ctx.linking.unlink(s.userId); await afterVerify(s.userId); return redirect(res, '/me'); }
      try {
        if (p === '/me/vrchat/start') {
          const r = await ctx.linking.start(s.userId, String(form.account || '').slice(0, 200));
          if (r.choices) return send(res, 200, page({ title: 'Which one?', user: view(s), body: `<h1>Which account is yours?</h1><div class="card">${r.choices.map((c) => `<form method="post" action="/me/vrchat/start"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><input type="hidden" name="account" value="${esc(c.id)}"><button class="link">${esc(c.displayName)}</button> <a class="muted" href="${esc(profileUrl(c.id))}">profile</a></form>`).join('')}</div>` }));
          return redirect(res, '/me');
        }
        if (p === '/me/vrchat/verify') { await ctx.linking.verify(s.userId); await afterVerify(s.userId); return redirect(res, '/me'); }
      } catch (e) {
        if (e instanceof VRChatError) return errorPage(res, s, 400, e.message.replace(/\*\*/g, '').replace('/vrchat link', 'Link'));
        throw e;
      }
      return errorPage(res, s, 404, 'There\'s no page here.');
    }
    res.writeHead(405, { Allow: 'GET, POST' }); res.end();
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      log.error(`${req.method} ${req.url} failed`, e);
      if (!res.headersSent) send(res, e.status || 500, page({ title: 'Error', body: '<h1>Something went wrong</h1><p>Please try again.</p>' }));
      else res.end();
    });
  });
}

export function startWeb(ctx) {
  const server = createWeb(ctx);
  return new Promise((resolve) => server.listen(ctx.cfg.web.port, ctx.cfg.web.host, () => {
    log.info(`Website on ${ctx.cfg.web.publicUrl} (listening on ${ctx.cfg.web.host}:${ctx.cfg.web.port})`);
    resolve(server);
  }));
}
