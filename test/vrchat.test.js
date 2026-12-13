import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUserId, makeCode, bioHasCode, trustRank, withProfile, VRChat, Linking, VRChatError } from '../src/services/vrchat.js';
import { totp } from '../src/core/totp.js';
import { tempStore, fakeFetch } from './helpers.js';

const ID = 'usr_12345678-1234-1234-1234-123456789abc';
const ID2 = 'usr_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

test('user ids from links', () => {
  assert.equal(parseUserId(`https://vrchat.com/home/user/${ID.toUpperCase()}`), ID);
  assert.equal(parseUserId('just a name'), null);
});

test('link codes avoid look-alike characters', () => {
  for (let i = 0; i < 200; i++) assert.match(makeCode(), /^MNH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test('bio check ignores case, spaces and zero-width characters', () => {
  assert.ok(bioHasCode({ bio: 'hello mnh-ab2c-dEf3 bye' }, 'MNH-AB2C-DEF3'));
  assert.ok(bioHasCode({ bio: 'MNH-AB2C​-DEF3' }, 'MNH-AB2C-DEF3'));
  assert.ok(bioHasCode({ bio: '', bioLinks: ['https://x/MNH-AB2C-DEF3'] }, 'MNH-AB2C-DEF3'));
  assert.ok(!bioHasCode({ bio: 'MNH-AB2C-DEF4' }, 'MNH-AB2C-DEF3'));
});

test('trust ranks', () => {
  assert.equal(trustRank(['system_trust_veteran']), 'Trusted User');
  assert.equal(trustRank([]), 'Visitor');
});

test('login with authenticator 2FA, cookie kept, user fetched', async () => {
  const { store, done } = tempStore();
  try {
    const secret = 'JBSWY3DPEHPK3PXP';
    const f = fakeFetch((url, o) => {
      if (url.endsWith('/auth/user')) {
        assert.match(o.headers.Authorization, /^Basic /);
        assert.match(o.headers['User-Agent'], /^MNH-Discord-Bot/);
        return { body: { requiresTwoFactorAuth: ['totp', 'otp'] }, headers: { 'set-cookie': 'auth=abc; Path=/' } };
      }
      if (url.endsWith('/auth/twofactorauth/totp/verify')) {
        // the code is made just before the request, so it may be from the previous 30 s window
        assert.ok([totp(secret), totp(secret, Date.now() - 30_000)].includes(JSON.parse(o.body).code));
        assert.match(o.headers.Cookie, /auth=abc/);
        return { body: { verified: true }, headers: { 'set-cookie': 'twoFactorAuth=xyz; Path=/' } };
      }
      if (url.endsWith('/users/' + ID)) { assert.match(o.headers.Cookie, /twoFactorAuth=xyz/); return { body: { id: ID, displayName: 'Rose' } }; }
      return { status: 404 };
    });
    const vr = new VRChat({ username: 'bot', password: 'pw', totpSecret: secret, contact: 'test' }, store, f);
    vr.lastCall = -Infinity;
    const u = await vr.getUser(ID);
    assert.equal(u.displayName, 'Rose');
    assert.match(store.get('vrchat.cookie'), /auth=abc.*twoFactorAuth=xyz/);
    assert.equal(await vr.getUser('not-an-id'), null);
    const before = f.calls.length;
    await vr.getUser(ID);
    assert.equal(f.calls.length, before, 'second read comes from the cache');
  } finally { done(); }
});

test('a refused login gives a clear error', async () => {
  const { store, done } = tempStore();
  try {
    const vr = new VRChat({ username: 'bot', password: 'bad', contact: 't' }, store, fakeFetch(() => ({ status: 401 })));
    await assert.rejects(vr.login(), (e) => e instanceof VRChatError && e.code === 'login-failed');
    const off = new VRChat({}, store, fakeFetch(() => ({})));
    await assert.rejects(off.login(), (e) => e.code === 'not-configured');
  } finally { done(); }
});

function fakeVrc(users) {
  return {
    getUser: async (id) => users.find((u) => u.id === id) || null,
    search: async (name) => users.filter((u) => u.displayName.toLowerCase().includes(name.toLowerCase())),
  };
}

test('linking: code, verify, one account per person', async () => {
  const { store, done } = tempStore();
  try {
    const users = [{ id: ID, displayName: 'Rose', bio: '' }, { id: ID2, displayName: 'Rosie', bio: '' }];
    const L = new Linking(store, fakeVrc(users));
    const many = await L.start('d1', 'ros');
    assert.equal(many.choices.length, 2);
    const r = await L.start('d1', 'Rose');
    assert.equal(r.user.id, ID);
    assert.equal((await L.start('d1', ID)).code, r.code, 'same account keeps the same code');
    await assert.rejects(L.verify('d1'), (e) => e.code === 'no-code');
    users[0].bio = `hi ${r.code}`;
    const u = await L.verify('d1');
    assert.equal(u.id, ID);
    assert.equal(L.link('d1').display_name, 'Rose');
    assert.equal(L.pending('d1'), null);
    await assert.rejects(L.start('d2', ID), (e) => e.code === 'taken');
    assert.ok(L.unlink('d1'));
    assert.equal(L.link('d1'), null);
  } finally { done(); }
});

test('linking codes expire after an hour', async () => {
  const { store, done } = tempStore();
  try {
    const L = new Linking(store, fakeVrc([{ id: ID, displayName: 'Rose', bio: '' }]));
    await L.start('d1', ID);
    store.q('UPDATE vrchat_pending SET created_at = ?').run(Date.now() - 61 * 60 * 1000);
    await assert.rejects(L.verify('d1'), (e) => e.code === 'expired');
    await assert.rejects(L.verify('d1'), (e) => e.code === 'no-pending');
  } finally { done(); }
});

test('profile fields from /profile fill in what /users leaves out', () => {
  const u = { id: ID, displayName: 'Rose', statusDescription: '' };
  assert.equal(withProfile(u, null), u);
  const m = withProfile(u, { bio: 'hi MNH-AB2C-DEF3', bioLinks: ['https://x'], statusDescription: 'cozy' });
  assert.equal(m.bio, 'hi MNH-AB2C-DEF3');
  assert.deepEqual(m.bioLinks, ['https://x']);
  assert.equal(m.statusDescription, 'cozy');
  assert.equal(m.displayName, 'Rose');
  assert.equal(withProfile(u, { profile: { bio: 'nested' } }).bio, 'nested');
  assert.equal(withProfile({ ...u, bio: 'old' }, { bio: '' }).bio, 'old', 'an empty profile field does not wipe a value');
});

test('getUserWithProfile reads /users and /profile', async () => {
  const { store, done } = tempStore();
  try {
    store.set('vrchat.cookie', 'auth=abc');
    const f = fakeFetch((url) => {
      if (url.endsWith('/users/' + ID)) return { body: { id: ID, displayName: 'Rose' } };
      if (url.endsWith('/profile/' + ID)) return { body: { bio: 'MNH-AB2C-DEF3' } };
      return { status: 404 };
    });
    const vr = new VRChat({ username: 'bot', password: 'pw', contact: 't' }, store, f);
    vr.lastCall = -Infinity;
    const u = await vr.getUserWithProfile(ID, true);
    assert.equal(u.displayName, 'Rose');
    assert.ok(bioHasCode(u, 'MNH-AB2C-DEF3'));
    const noProfile = new VRChat({ username: 'bot', password: 'pw', contact: 't' }, store,
      fakeFetch((url) => (url.endsWith('/users/' + ID) ? { body: { id: ID, displayName: 'Rose' } } : { status: 500 })));
    noProfile.lastCall = -Infinity;
    assert.equal((await noProfile.getUserWithProfile(ID, true)).displayName, 'Rose', 'a failed profile read still returns the user');
  } finally { done(); }
});

test('linking verifies a code that is only in the /profile bio', async () => {
  const { store, done } = tempStore();
  try {
    const users = [{ id: ID, displayName: 'Rose' }];
    const profiles = { [ID]: { bio: '' } };
    const vrc = { ...fakeVrc(users), getUserWithProfile: async (id) => withProfile(users.find((u) => u.id === id), profiles[id]) };
    const L = new Linking(store, vrc);
    const r = await L.start('d1', ID);
    await assert.rejects(L.verify('d1'), (e) => e.code === 'no-code');
    profiles[ID].bio = `hi ${r.code}`;
    assert.equal((await L.verify('d1')).id, ID);
  } finally { done(); }
});
