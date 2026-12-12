import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeb, signed, unsign, parseCookies } from '../src/web/server.js';
import { markdown, esc, lineChart } from '../src/web/render.js';
import { readConfig } from '../src/config.js';
import { Levels } from '../src/core/levels.js';
import { PlayerHistory } from '../src/services/players.js';
import { Linking } from '../src/services/vrchat.js';
import { tempStore, fakeFetch } from './helpers.js';

test('signed cookies', () => {
  const t = signed('s'.repeat(32), 'abc');
  assert.equal(unsign('s'.repeat(32), t), 'abc');
  assert.equal(unsign('s'.repeat(32), t.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))), null);
  assert.equal(unsign('x'.repeat(32), t), null);
  assert.equal(unsign('s'.repeat(32), undefined), null);
  assert.deepEqual(parseCookies('a=1; b=x%20y'), { a: '1', b: 'x y' });
});

test('markdown escapes HTML and keeps safe links only', () => {
  const h = markdown('# Title\n\nHi **there** <script>x</script> [ok](https://a.b) [bad](javascript:alert(1))\n\n- one\n- two');
  assert.match(h, /<h2>Title<\/h2>/);
  assert.match(h, /<strong>there<\/strong>/);
  assert.ok(!h.includes('<script>'));
  assert.match(h, /<a href="https:\/\/a.b">ok<\/a>/);
  assert.ok(!h.includes('href="javascript'));
  assert.match(h, /<ul>\n<li>one<\/li>\n<li>two<\/li>\n<\/ul>/);
  const t = markdown('| A | B |\n| --- | --- |\n| `x` | y |');
  assert.match(t, /<table>\n<tr><th>A<\/th><th>B<\/th><\/tr>\n<tr><td><code>x<\/code><\/td><td>y<\/td><\/tr>\n<\/table>/);
  assert.equal(esc('<"&\'>'), '&lt;&quot;&amp;&#39;&gt;');
});

test('charts', () => {
  assert.match(lineChart([{ label: 'a', values: [1, null, 3], cls: 'steam' }]), /<path class="line steam" d="M[^"]+M/);
  assert.match(lineChart([{ label: 'a', values: [null], cls: 'x' }]), /No data yet/);
});

async function withServer(fn) {
  const { store, done } = tempStore();
  const env = { DISCORD_CLIENT_ID: '111', DISCORD_CLIENT_SECRET: 'cs', SESSION_SECRET: 'k'.repeat(40), PUBLIC_URL: 'http://localhost' };
  const vrUsers = [{ id: 'usr_12345678-1234-1234-1234-123456789abc', displayName: 'Rose', bio: '' }];
  const vrchat = { configured: true, getUser: async (id) => vrUsers.find((u) => u.id === id) || null, search: async () => vrUsers };
  const ctx = { cfg: readConfig(env), store, levels: new Levels(store), players: new PlayerHistory(store), vrchat, linking: new Linking(store, vrchat), status: { current: null }, client: null };
  const discord = fakeFetch((url, o) => {
    if (url.endsWith('/oauth2/token')) { assert.equal(new URLSearchParams(o.body).get('code'), 'good'); return { body: { access_token: 'at' } }; }
    if (url.endsWith('/users/@me')) return { body: { id: '222', username: 'edx', global_name: 'E_DX', avatar: null } };
    if (url.endsWith('/users/@me/guilds')) return { body: [] };
    return { status: 404 };
  });
  const server = createWeb(ctx, { fetchImpl: discord });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn({ base, ctx, vrUsers }); } finally { await new Promise((r) => server.close(r)); done(); }
}

const get = (url, cookie = '') => fetch(url, { redirect: 'manual', headers: { cookie } });

test('website: public pages, login, profile, VRChat link, data export and delete', async () => {
  await withServer(async ({ base, ctx, vrUsers }) => {
    for (const p of ['/', '/status', '/status?range=week', '/privacy', '/terms']) {
      const r = await get(base + p);
      assert.equal(r.status, 200, p);
      const html = await r.text();
      assert.match(html, /edx-rose\.css/);
      assert.match(r.headers.get('content-security-policy'), /script-src 'none'/);
    }
    assert.equal((await get(base + '/static/edx-rose.css')).status, 200);
    assert.equal((await get(base + '/static/../config.js')).status, 404);
    assert.equal((await get(base + '/nope')).status, 404);
    assert.deepEqual(await (await get(base + '/healthz')).json(), { ok: true, discord: false, guilds: 0 });
    assert.equal((await get(base + '/me')).headers.get('location'), '/login');

    // log in
    const login = await get(base + '/login');
    const loc = new URL(login.headers.get('location'));
    assert.equal(loc.hostname, 'discord.com');
    assert.equal(loc.searchParams.get('redirect_uri'), 'http://localhost/auth/callback');
    const stateCookie = login.headers.get('set-cookie').split(';')[0];
    const bad = await get(`${base}/auth/callback?code=good&state=wrong`, stateCookie);
    assert.equal(bad.status, 400);
    const cb = await get(`${base}/auth/callback?code=good&state=${loc.searchParams.get('state')}`, stateCookie);
    assert.equal(cb.status, 303);
    const sid = cb.headers.getSetCookie().find((c) => c.startsWith('mnh_sid=')).split(';')[0];
    const me = await (await get(base + '/me', sid)).text();
    assert.match(me, /Hi E_DX/);
    const csrf = me.match(/name="csrf" value="([^"]+)"/)[1];
    assert.ok(!JSON.stringify(ctx.store.q('SELECT data FROM web_sessions').all()).includes('"at"'), 'the Discord token is not stored');

    const post = (p, form, cookie = sid) => fetch(base + p, { method: 'POST', redirect: 'manual', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
    assert.equal((await post('/me/vrchat/start', { account: 'Rose' })).status, 403, 'no CSRF token is refused');
    assert.equal((await post('/me/vrchat/start', { csrf, account: vrUsers[0].id })).status, 303);
    const code = ctx.linking.pending('222').code;
    assert.match(await (await get(base + '/me', sid)).text(), new RegExp(code));
    assert.equal((await post('/me/vrchat/verify', { csrf })).status, 400, 'code not in bio yet');
    vrUsers[0].bio = code;
    assert.equal((await post('/me/vrchat/verify', { csrf })).status, 303);
    assert.equal(ctx.linking.link('222').display_name, 'Rose');

    const exp = await get(base + '/me/export', sid);
    assert.match(exp.headers.get('content-disposition'), /attachment/);
    assert.equal((await exp.json()).vrchat.display_name, 'Rose');

    assert.equal((await post('/me/delete', { csrf, sure: 'yes' })).status, 303);
    assert.equal(ctx.linking.link('222'), null);
    assert.equal((await get(base + '/me', sid)).headers.get('location'), '/login', 'deleting also logs out');
  });
});

test('website: the theme link sets Rose Dawn or E_DX Rose with a cookie, and goes back to the page', async () => {
  await withServer(async ({ base }) => {
    const plain = await (await get(base + '/status')).text();
    assert.match(plain, /<html lang="en-GB">/);
    assert.match(plain, /class="theme-link to-light"/);
    const light = await fetch(base + '/theme?set=light', { redirect: 'manual', headers: { referer: base + '/status?range=week' } });
    assert.equal(light.status, 303);
    assert.equal(light.headers.get('location'), '/status?range=week');
    assert.match(light.headers.get('set-cookie'), /^mnh_theme=light;.*HttpOnly/);
    assert.match(await (await get(base + '/status', 'mnh_theme=light')).text(), /<html lang="en-GB" data-theme="light">/);
    assert.match(await (await get(base + '/', 'mnh_theme=dark')).text(), /<html lang="en-GB" data-theme="dark">/);
    assert.match(await (await get(base + '/', 'mnh_theme=<script>')).text(), /<html lang="en-GB">/);
    // back to following the device; never sent off to another site
    const auto = await fetch(base + '/theme?set=auto', { redirect: 'manual', headers: { referer: 'https://evil.example/x' } });
    assert.equal(auto.headers.get('location'), '/');
    assert.match(auto.headers.get('set-cookie'), /^mnh_theme=;.*Max-Age=0/);
  });
});
