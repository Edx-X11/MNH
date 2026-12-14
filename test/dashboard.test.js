import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeb, signed } from '../src/web/server.js';
import { PERM } from '../src/web/dashboard.js';
import { readConfig } from '../src/config.js';
import { Levels } from '../src/core/levels.js';
import { PlayerHistory } from '../src/services/players.js';
import { Linking } from '../src/services/vrchat.js';
import { tempStore } from './helpers.js';

const SECRET = 'k'.repeat(40);
const G1 = '100000000000000001'; // managed by 222
const G2 = '100000000000000002'; // 222 is a plain member
const G3 = '100000000000000003'; // MNH is here, 222 isn't
const ME = '222222222222222222';

// Discord-like permission sets: Administrator counts as every permission, like discord.js
const perms = (bits) => ({ has: (b) => (bits & b) === b || (bits & PERM.Administrator) === PERM.Administrator });
const CAN_POST = PERM.ViewChannel | PERM.SendMessages | PERM.EmbedLinks;

function fakeGuild(id, name, { managers = [], members = [] } = {}) {
  const g = { id, name, ownerId: '999', memberCount: 4, iconURL: () => null, channels: { cache: new Map() }, roles: { cache: new Map() } };
  const add = (map, o) => map.set(o.id, o);
  const me = { id: 'bot', displayName: 'mnh', permissions: perms(PERM.ManageRoles), roles: { highest: { position: 10 } } };
  const ch = (cid, cname, type, bits) => add(g.channels.cache, { id: cid, name: cname, type, guild: g, rawPosition: g.channels.cache.size, permissionsFor: () => perms(bits) });
  ch(id + '1', 'welcome', 0, CAN_POST);
  ch(id + '2', 'level-ups', 0, CAN_POST);
  ch(id + '3', 'secret', 0, PERM.ViewChannel); // MNH can't post here
  ch(id + '4', 'Hangout', 2, CAN_POST); // voice
  const role = (rid, rname, position, extra = {}) => add(g.roles.cache, { id: rid, name: rname, position, managed: false, permissions: perms(0n), ...extra });
  role(id, '@everyone', 0);
  role(id + '5', 'Member', 3);
  role(id + '6', 'BAAS', 4);
  role(id + '7', 'Founders', 20); // above MNH
  role(id + '8', 'mnh', 9, { managed: true });
  role(id + '9', 'Admins', 5, { permissions: perms(PERM.Administrator) });
  const people = new Map();
  for (const [uid, dn, bits] of [...managers.map((u) => [u, 'Maddie', PERM.ManageGuild]), ...members.map((u) => [u, 'Kyotaa', 0n])]) {
    people.set(uid, { id: uid, displayName: dn, user: { username: dn.toLowerCase(), bot: false }, permissions: perms(bits), roles: { cache: new Map(), add: async () => {}, remove: async () => {} }, guild: g });
  }
  g.members = {
    me, cache: people,
    async fetch(arg) {
      if (typeof arg === 'string') { const m = people.get(arg); if (!m) throw new Error('Unknown Member'); return m; }
      if (arg?.user) return new Map(arg.user.filter((u) => people.has(u)).map((u) => [u, people.get(u)]));
      if (arg?.query != null) return new Map([...people].filter(([, m]) => m.displayName.toLowerCase().startsWith(arg.query.toLowerCase())));
      return people;
    },
  };
  return g;
}

async function withDash(fn, { youtube = false, publicInvite = true } = {}) {
  const { store, done } = tempStore();
  const env = { DISCORD_CLIENT_ID: '111', DISCORD_CLIENT_SECRET: 'cs', SESSION_SECRET: SECRET, PUBLIC_URL: 'http://localhost', MUSIC_YOUTUBE: youtube ? 'true' : 'false', PUBLIC_INVITE: String(publicInvite) };
  const GRP = 'grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db';
  const vrchat = {
    configured: true, health: () => ({ configured: true, loggedIn: true, waiting: false }), getUser: async () => null, search: async () => [],
    findGroup: async (ref) => (ref.id === GRP || (ref.shortCode === 'RBI' && ref.discriminator === '1836') ? { id: GRP, name: 'RBIndustries' } : null),
  };
  const guilds = new Map([
    [G1, fakeGuild(G1, 'RBIndustries <b>&', { managers: [ME], members: ['333333333333333333'] })],
    [G2, fakeGuild(G2, 'Other', { members: [ME] })],
    [G3, fakeGuild(G3, 'Elsewhere')],
  ]);
  const client = { guilds: { cache: guilds }, isReady: () => true };
  const ctx = { cfg: readConfig(env), store, levels: new Levels(store), players: new PlayerHistory(store), vrchat, linking: new Linking(store, vrchat), status: { current: null }, client };
  const server = createWeb(ctx);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const csrf = 'c'.repeat(32);
  store.q('INSERT INTO web_sessions (id, user_id, data, expires_at) VALUES (?, ?, ?, ?)')
    .run('sess1', ME, JSON.stringify({ name: 'Maddie', avatar: 'https://cdn.discordapp.com/embed/avatars/0.png', guilds: [G1, G2, G3], csrf }), Date.now() + 86400000);
  const cookie = `mnh_sid=${encodeURIComponent(signed(SECRET, 'sess1'))}`;
  const get = (p, c = cookie) => fetch(base + p, { redirect: 'manual', headers: { cookie: c } });
  const post = (p, form, { withCsrf = true } = {}) => fetch(base + p, {
    method: 'POST', redirect: 'manual', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(withCsrf ? { csrf, ...form } : form),
  });
  try { await fn({ base, ctx, store, guilds, get, post, G: guilds.get(G1) }); } finally { await new Promise((r) => server.close(r)); done(); }
}

const noInlineStyles = (html, where) => assert.ok(!/\sstyle="/.test(html), `${where} has an inline style, which the CSP blocks`);

test('dashboard: who can see which servers', async () => {
  await withDash(async ({ get }) => {
    assert.equal((await get('/servers', '')).headers.get('location'), '/login', 'logged out goes to login');
    assert.equal((await get(`/servers/${G1}`, '')).headers.get('location'), '/login');
    const list = await (await get('/servers')).text();
    assert.match(list, new RegExp(`/servers/${G1}`));
    assert.ok(!list.includes(`/servers/${G2}`), 'no Manage Server: not listed');
    assert.ok(!list.includes(`/servers/${G3}`), 'not a member: not listed');
    assert.match(list, /RBIndustries &lt;b&gt;&amp;/, 'server names are escaped');
    assert.match(list, /href="\/servers" aria-current="page"/);
    for (const p of [`/servers/${G2}`, `/servers/${G3}`, '/servers/100000000000000009', '/servers/abc', `/servers/${G1}/nope`]) {
      assert.equal((await get(p)).status, 404, p);
    }
  });
});

test('dashboard: every page renders, escapes and needs no inline styles', async () => {
  await withDash(async ({ get, store, G }) => {
    store.q('INSERT INTO reaction_roles (guild_id, channel_id, message_id, emoji, role_id, mode) VALUES (?, ?, ?, ?, ?, ?)').run(G1, G1 + '1', '555555555555555555', '🥽', G1 + '5', 'unique');
    for (const s of ['', '/welcome', '/roles', '/levels', '/members', '/vrchat', '/logs', '/music', '/panels']) {
      const r = await get(`/servers/${G1}${s}`);
      assert.equal(r.status, 200, s);
      const html = await r.text();
      noInlineStyles(html, s || 'overview');
      assert.ok(!html.includes('<b>&'), `${s}: the server name is escaped`);
      assert.match(r.headers.get('content-security-policy'), /script-src 'none'/);
    }
    const over = await (await get(`/servers/${G1}`)).text();
    assert.match(over, /Online/);
    assert.match(over, /Logged in/);
    assert.match(over, /Nothing changed here from the dashboard yet/);
    const panels = await (await get(`/servers/${G1}/panels`)).text();
    assert.match(panels, /Pick one/);
    assert.match(panels, /🥽/);
    // only channels MNH can post in, and only roles it can give
    const welcome = await (await get(`/servers/${G1}/welcome`)).text();
    assert.match(welcome, />#welcome</);
    assert.ok(!welcome.includes('#secret') && !welcome.includes('Hangout'));
    const roles = await (await get(`/servers/${G1}/roles`)).text();
    assert.match(roles, />Member</);
    for (const bad of ['Founders', '@everyone', '>mnh<']) assert.ok(!roles.includes(bad), bad);
    assert.equal(G.name, 'RBIndustries <b>&');
  });
});

test('dashboard: saving settings checks everything and logs the change', async () => {
  await withDash(async ({ get, post, store }) => {
    const u = (s) => `/servers/${G1}/${s}`;
    assert.equal((await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: G1 + '1', message: 'Hi {user}' }, { withCsrf: false })).status, 403, 'no CSRF token');

    // welcome
    let r = await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: '', message: 'Hi' });
    assert.equal(r.status, 400);
    assert.match(await r.text(), /Pick a channel for welcome messages/);
    r = await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: G1 + '3', message: 'Hi' });
    assert.equal(r.status, 400, 'a channel MNH can\'t post in');
    r = await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: G2 + '1', message: 'Hi' });
    assert.equal(r.status, 400, 'a channel from another server');
    r = await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: G1 + '1', message: '   ' });
    assert.equal(r.status, 400, 'an empty message');
    r = await post(u('welcome'), { section: 'welcome', enabled: 'on', channel: G1 + '1', message: 'Welcome to **{server}**, {user}! You\'re our {countth}.', dm: '' });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), u('welcome') + '?saved=1');
    let w = store.settings(G1).welcome;
    assert.deepEqual([w.enabled, w.channelId, w.dm], [true, G1 + '1', false]);
    const page = await (await get(u('welcome') + '?saved=1')).text();
    assert.match(page, /Saved\./);
    assert.match(page, /Welcome to RBIndustries &lt;b&gt;&amp;, @Maddie! You&#39;re our 4th\./, 'the preview is filled in and escaped');
    r = await post(u('welcome'), { section: 'welcome', channel: G1 + '1', message: 'x', dm: 'Hello in DMs' });
    w = store.settings(G1).welcome;
    assert.deepEqual([w.enabled, w.dm, w.dmMessage], [false, true, 'Hello in DMs'], 'an unticked box turns it off');
    r = await post(u('welcome'), { section: 'goodbye', enabled: 'on', channel: G1 + '2', message: 'Bye {username}' });
    assert.equal(store.settings(G1).goodbye.channelId, G1 + '2');

    // auto roles
    assert.equal((await post(u('roles/add'), { role: G1 + '7', target: 'humans' })).status, 400, 'above MNH');
    assert.equal((await post(u('roles/add'), { role: G1 + '8', target: 'humans' })).status, 400, 'managed');
    assert.equal((await post(u('roles/add'), { role: G1, target: 'humans' })).status, 400, '@everyone');
    assert.equal((await post(u('roles/add'), { role: G1 + '9', target: 'humans' })).status, 400, 'Administrator');
    assert.equal((await post(u('roles/add'), { role: G2 + '5', target: 'humans' })).status, 400, 'another server\'s role');
    assert.equal((await post(u('roles/add'), { role: G1 + '5', target: 'everyone-ever' })).status, 303);
    assert.deepEqual(store.q('SELECT role_id, target FROM auto_roles').all().map((x) => ({ ...x })), [{ role_id: G1 + '5', target: 'humans' }], 'unknown targets mean people');
    assert.equal((await post(u('roles/add'), { role: G1 + '5', target: 'bots' })).status, 303);
    assert.equal((await post(u('roles/remove'), { role: G1 + '5', target: 'humans' })).status, 303);
    assert.deepEqual(store.q('SELECT target FROM auto_roles').all().map((x) => x.target), ['bots'], 'removing one keeps the other');
    assert.equal((await post(u('roles/remove'), { role: 'x' })).status, 400);

    // levels
    assert.equal((await post(u('levels'), { enabled: 'on', announce: '', message: 'GG', cooldown: '-1', voicexp: '5' })).status, 400);
    assert.equal((await post(u('levels'), { enabled: 'on', announce: '', message: 'GG', cooldown: '1.5', voicexp: '5' })).status, 400);
    assert.equal((await post(u('levels'), { enabled: 'on', announce: '', message: 'GG', cooldown: '60', voicexp: '51' })).status, 400);
    assert.equal((await post(u('levels'), { enabled: 'on', announce: G1 + '3', message: 'GG', cooldown: '60', voicexp: '5' })).status, 400);
    assert.equal((await post(u('levels'), { enabled: 'on', announce: 'off', message: 'GG {user}', cooldown: '30', voicexp: '0' })).status, 303);
    let l = store.settings(G1).levels;
    assert.deepEqual([l.enabled, l.channelId, l.cooldownSec, l.voiceXpPerMinute, l.stackRewards, l.xpMin], [true, 'off', 30, 0, false, 15]);
    assert.match(await (await get(u('levels'))).text(), /<option value="off" selected>/);
    assert.equal((await post(u('levels'), { announce: G1 + '2', message: 'GG', cooldown: '60', voicexp: '5', stack: 'on' })).status, 303);
    l = store.settings(G1).levels;
    assert.deepEqual([l.enabled, l.channelId, l.stackRewards], [false, G1 + '2', true]);
    assert.equal((await post(u('levels/reward/add'), { level: '0', role: G1 + '6' })).status, 400);
    assert.equal((await post(u('levels/reward/add'), { level: '10', role: G1 + '7' })).status, 400);
    assert.equal((await post(u('levels/reward/add'), { level: '10', role: G1 + '6' })).status, 303);
    assert.match(await (await get(u('levels'))).text(), /Level 10<\/strong><span>BAAS/);
    assert.equal((await post(u('levels/reward/remove'), { role: G1 + '6' })).status, 303);
    assert.equal(store.q('SELECT COUNT(*) AS n FROM level_rewards').get().n, 0);

    // vrchat, logs, music
    assert.equal((await post(u('vrchat'), { role: G1 + '7', alerts: '' })).status, 400);
    assert.equal((await post(u('vrchat'), { role: G1 + '5', alerts: G1 + '2' })).status, 303);
    assert.deepEqual([store.settings(G1).vrchat.verifiedRoleId, store.settings(G1).vrchat.statusChannelId], [G1 + '5', G1 + '2']);
    assert.equal((await post(u('vrchat'), { role: '', alerts: '' })).status, 303);
    assert.deepEqual([store.settings(G1).vrchat.verifiedRoleId, store.settings(G1).vrchat.statusChannelId], [null, null]);
    assert.equal((await post(u('logs'), { channel: G1 + '4' })).status, 400, 'a voice channel');
    assert.equal((await post(u('logs'), { channel: G1 + '1' })).status, 303);
    assert.equal(store.settings(G1).logs.channelId, G1 + '1');
    assert.equal((await post(u('music'), { dj: G1 + '6', youtube: 'on' })).status, 303);
    assert.deepEqual([store.settings(G1).music.djRoleId, store.settings(G1).music.youtube], [G1 + '6', null], 'YouTube stays off when the bot owner has it off');

    // unknown actions, and the log of changes
    assert.equal((await post(`/servers/${G1}/drop-tables`, {})).status, 404);
    const over = await (await get(`/servers/${G1}`)).text();
    assert.match(over, /Recent dashboard changes/);
    assert.match(over, /Logs to #welcome/);
    assert.match(over, /<td>Maddie<\/td>/);
    assert.ok(store.q('SELECT COUNT(*) AS n FROM dashboard_log').get().n >= 10);
  });
});

test('dashboard: YouTube can be turned on per server when the bot owner allows it', async () => {
  await withDash(async ({ post, get, store }) => {
    assert.match(await (await get(`/servers/${G1}/music`)).text(), /Allow YouTube/);
    await post(`/servers/${G1}/music`, { dj: '' });
    assert.equal(store.settings(G1).music.youtube, false);
    await post(`/servers/${G1}/music`, { dj: '', youtube: 'on' });
    assert.equal(store.settings(G1).music.youtube, true);
  }, { youtube: true });
});

test('dashboard: members, search, setting XP, and losing Manage Server', async () => {
  await withDash(async ({ get, post, ctx, store, G }) => {
    ctx.levels.setXp(G1, '333333333333333333', 500);
    ctx.levels.setXp(G1, ME, 900);
    store.q('INSERT INTO vrchat_links (user_id, vrc_user_id, display_name, verified_at) VALUES (?, ?, ?, ?)').run(ME, 'usr_x', 'Māddie <3', Date.now());
    let html = await (await get(`/servers/${G1}/members`)).text();
    assert.ok(html.indexOf('Maddie') < html.indexOf('Kyotaa'), 'most XP first');
    assert.match(html, /Linked<\/span>: Māddie &lt;3/);
    assert.match(html, /Page 1 of 1/);
    html = await (await get(`/servers/${G1}/members?q=kyo`)).text();
    assert.match(html, /Kyotaa/);
    assert.ok(!html.includes('<td>Maddie'));
    assert.match(await (await get(`/servers/${G1}/members?q=zzz`)).text(), /No one's name starts with that/);

    assert.equal((await post(`/servers/${G1}/members/xp`, { user: '333333333333333333', xp: '-5' })).status, 400);
    assert.equal((await post(`/servers/${G1}/members/xp`, { user: '444444444444444444', xp: '5' })).status, 400, 'not in the server');
    assert.equal((await post(`/servers/${G1}/members/xp`, { user: '333333333333333333', xp: '1234' })).status, 303);
    assert.equal(ctx.levels.row(G1, '333333333333333333').xp, 1234);

    // Manage Server taken away: pages and saves stop at once, even with a live session
    G.members.cache.get(ME).permissions = perms(0n);
    assert.equal((await get(`/servers/${G1}`)).status, 404);
    assert.equal((await post(`/servers/${G1}/logs`, { channel: '' })).status, 404);
    assert.equal(store.settings(G1).logs.channelId, null);
  });
});

test('dashboard: its log goes with the server and with the person', async () => {
  await withDash(async ({ post, store }) => {
    await post(`/servers/${G1}/logs`, { channel: G1 + '1' });
    assert.equal(store.exportUser(ME).dashboardChanges.length, 1);
    store.deleteUser(ME);
    assert.equal(store.q('SELECT COUNT(*) AS n FROM dashboard_log').get().n, 0);
    store.q('INSERT INTO dashboard_log (guild_id, user_id, action, at) VALUES (?, ?, ?, ?)').run(G1, '333333333333333333', 'x', 1);
    store.forgetGuild(G1);
    assert.equal(store.q('SELECT COUNT(*) AS n FROM dashboard_log').get().n, 0);
  });
});

test('FAQ page, nav links, and the profile progress bars', async () => {
  await withDash(async ({ get, ctx }) => {
    const r = await get('/faq', '');
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /<h2>Frequently asked questions<\/h2>/);
    assert.match(html, /href="\/faq" aria-current="page"/);
    assert.match(html, /<a href="\/privacy">privacy policy<\/a>/);
    assert.match(html, /href="\/servers">Servers</);
    ctx.levels.setXp(G1, ME, 300);
    const me = await (await get('/me')).text();
    assert.match(me, /<progress max="100" value="\d+"/);
    noInlineStyles(me, '/me');
  });
});

test('search engines: public pages are described and listed, private ones are not', async () => {
  await withDash(async ({ get }) => {
    for (const p of ['/', '/status', '/faq', '/privacy', '/terms']) {
      const html = await (await get(p, '')).text();
      assert.match(html, /<meta name="description" content="[^"]{50,}">/, p);
      assert.match(html, new RegExp(`<link rel="canonical" href="http://localhost${p === '/' ? '/' : p}">`), p);
      assert.match(html, /<meta property="og:title"/, p);
      assert.ok(!html.includes('noindex'), p);
      const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
      assert.equal(ld.author['@id'], 'https://maddie.etworks.xyz/#me', p);
      assert.equal(ld.about['@id'], 'https://mnh.etworks.xyz/#app', p);
    }
    const faq = JSON.parse((await (await get('/faq', '')).text()).match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.ok(faq['@type'].includes('FAQPage'));
    assert.ok(faq.mainEntity.length >= 10);
    assert.equal(faq.mainEntity[0].name, 'What is MNH?');
    assert.ok(faq.mainEntity.every((q) => q.acceptedAnswer.text.length > 20 && !/[*`[\]]/.test(q.acceptedAnswer.text)));
    for (const p of ['/me', `/servers/${G1}`, '/servers', '/status?range=week', '/nope']) {
      const r = await get(p);
      if (r.status === 200 || r.status === 404) assert.match(await r.text(), /<meta name="robots" content="noindex">/, p);
    }
    assert.equal((await get('/healthz', '')).headers.get('x-robots-tag'), 'noindex');
    const robots = await (await get('/robots.txt', '')).text();
    assert.match(robots, /Disallow: \/servers/);
    assert.match(robots, /Disallow: \/me/);
    assert.match(robots, /Sitemap: http:\/\/localhost\/sitemap\.xml/);
    const map = await (await get('/sitemap.xml', '')).text();
    assert.match(map, /<loc>http:\/\/localhost\/faq<\/loc>/);
    assert.ok(!map.includes('/servers') && !map.includes('/me'));
  });
});

test('invites: a public bot offers the invite, a private one offers the self-hosting guide', async () => {
  await withDash(async ({ get }) => {
    const open = await (await get('/', '')).text();
    assert.match(open, />Add MNH to a server</);
    assert.ok(!open.includes('only for its owner'));
    assert.match((await get('/invite', '')).headers.get('location'), /^https:\/\/discord\.com\/oauth2\/authorize\?client_id=111&/);
  });
  await withDash(async ({ get }) => {
    const home = await (await get('/', '')).text();
    assert.ok(!home.includes('Add MNH to a server'));
    assert.match(home, /href="https:\/\/github.com\/Edx-X11\/MNH\/wiki\/Self-Hosting">Run your own MNH</);
    assert.equal((await get('/invite', '')).headers.get('location'), 'https://github.com/Edx-X11/MNH/wiki/Self-Hosting');
    assert.match(await (await get('/servers')).text(), /<a href="\/invite">Run your own MNH<\/a>/);
    assert.match(home, /only for its owner's own servers/);
    assert.match(home, /<a href="https:\/\/github.com\/Edx-X11\/MNH\/wiki\/Self-Hosting">run your own copy<\/a>/);
    assert.match(await (await get('/servers')).text(), /only for its owner's own servers/);
  }, { publicInvite: false });
});

test('dashboard: the live group instances setting', async () => {
  await withDash(async ({ get, post, store, G }) => {
    G.channels.cache.set(G1 + '0', { id: G1 + '0', name: 'instances', type: 15, guild: G, rawPosition: 9, permissionsFor: () => perms(CAN_POST) });
    const u = `/servers/${G1}/vrchat`;
    assert.match(await (await get(u)).text(), /💬 instances/, 'forum channels can be picked');
    assert.equal((await post(u, { role: '', alerts: '', group: '', instances: G1 + '0' })).status, 400, 'a channel without a group');
    assert.equal((await post(u, { role: '', alerts: '', group: 'not a group', instances: '' })).status, 400);
    assert.equal((await post(u, { role: '', alerts: '', group: 'https://vrc.group/NOPE.0000', instances: '' })).status, 400);
    assert.equal((await post(u, { role: '', alerts: '', group: 'https://vrc.group/RBI.1836', instances: G1 + '3' })).status, 400, 'a channel MNH can\'t post in');
    assert.equal((await post(u, { role: '', alerts: '', group: 'https://vrc.group/RBI.1836', instances: G1 + '0' })).status, 303);
    let v = store.settings(G1).vrchat;
    assert.deepEqual([v.groupId, v.groupName, v.instancesChannelId], ['grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db', 'RBIndustries', G1 + '0']);
    const page = await (await get(u)).text();
    assert.match(page, /value="https:\/\/vrchat.com\/home\/group\/grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db"/);
    assert.match(page, /Now: RBIndustries/);
    assert.equal((await post(u, { role: '', alerts: '', group: 'https://vrchat.com/home/group/grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db', instances: '' })).status, 303);
    v = store.settings(G1).vrchat;
    assert.deepEqual([v.groupId, v.instancesChannelId], ['grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db', null], 'turning the list off keeps the group');
    assert.equal((await post(u, { role: '', alerts: '', group: '', instances: '' })).status, 303);
    assert.equal(store.settings(G1).vrchat.groupId, null);
  });
});
