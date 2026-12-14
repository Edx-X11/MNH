// VRChat: a small client for the VRChat API (the same API the VRChat website uses), used to
// read public profiles for account linking, and the online-user count.
//
// The bot logs in with its own VRChat account (VRCHAT_USERNAME / VRCHAT_PASSWORD, with 2FA from
// VRCHAT_TOTP_SECRET). The login cookie is kept in the database so the bot doesn't log in again
// on every restart: VRChat limits logins strictly. Requests are spaced out and cached.
import crypto from 'node:crypto';
import { totp } from '../core/totp.js';
import { logger } from '../log.js';

const log = logger('vrchat');
export const API = 'https://api.vrchat.cloud/api/1';
const USER_ID = /^usr_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Finds a VRChat user id in a profile link or a bare id. */
export function parseUserId(text) {
  const m = String(text || '').match(/usr_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return m ? m[0].toLowerCase() : null;
}

/** A link code people paste into their VRChat bio, e.g. MNH-7QX2-K9PD. No look-alike letters. */
export function makeCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => Array.from({ length: 4 }, () => abc[crypto.randomInt(abc.length)]).join('');
  return `MNH-${pick()}-${pick()}`;
}

/** True if the bio (or status) contains the code, ignoring case, spaces and zero-width tricks. */
export function bioHasCode(user, code) {
  const norm = (s) => String(s || '').replace(/[\s​-‏⁠﻿]/g, '').toUpperCase();
  const want = norm(code);
  return [user.bio, user.statusDescription, ...(user.bioLinks || [])].some((t) => norm(t).includes(want));
}

/** Profile fields that VRChat moved from /users/{id} to /profile/{id} in its 2026 profile update. */
const PROFILE_FIELDS = ['bio', 'bioLinks', 'statusDescription', 'pronouns', 'profilePicOverride', 'userIcon'];

/** A user with the fields from their /profile/{id} reply filled in (bio, bio links, ...). */
export function withProfile(user, profile) {
  if (!user || !profile || typeof profile !== 'object') return user;
  const src = profile.profile && typeof profile.profile === 'object' ? profile.profile : profile;
  const out = { ...user };
  for (const k of PROFILE_FIELDS) {
    const v = src[k];
    if (Array.isArray(v) ? v.length : typeof v === 'string' && v) out[k] = v;
  }
  return out;
}

/** VRChat trust rank from the user's tags. */
export function trustRank(tags = []) {
  if (tags.includes('system_trust_legend') || tags.includes('system_trust_veteran')) return 'Trusted User';
  if (tags.includes('system_trust_trusted')) return 'Known User';
  if (tags.includes('system_trust_known')) return 'User';
  if (tags.includes('system_trust_intermediate')) return 'New User';
  if (tags.includes('system_trust_basic')) return 'New User';
  return 'Visitor';
}

export const profileUrl = (id) => `https://vrchat.com/home/user/${id}`;

export class VRChat {
  constructor(config, store, fetchImpl = globalThis.fetch) {
    this.cfg = config;
    this.store = store;
    this.fetch = fetchImpl;
    this.cookie = store.get('vrchat.cookie') || '';
    this.queue = Promise.resolve();
    this.lastCall = 0;
    this.cache = new Map();
    this.loginBlockedUntil = 0;
  }

  get configured() { return Boolean(this.cfg.username && this.cfg.password); }

  /** For the dashboard: is the bot account logged in, or waiting before it may try again? */
  health() { return { configured: this.configured, loggedIn: Boolean(this.cookie), waiting: Date.now() < this.loginBlockedUntil }; }

  headers(extra = {}) {
    return {
      'User-Agent': `MNH-Discord-Bot/1.0 ${this.cfg.contact}`,
      Accept: 'application/json',
      ...(this.cookie ? { Cookie: this.cookie } : {}),
      ...extra,
    };
  }

  saveCookies(res) {
    const set = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    if (!set.length) return;
    const jar = new Map(this.cookie.split('; ').filter(Boolean).map((c) => [c.split('=')[0], c]));
    for (const c of set) { const kv = c.split(';')[0]; jar.set(kv.split('=')[0], kv); }
    this.cookie = [...jar.values()].join('; ');
    this.store.set('vrchat.cookie', this.cookie);
  }

  /** One request at a time, at least 1.2 s apart (VRChat asks API users to go gently). */
  request(path, opts = {}) {
    const run = async () => {
      const wait = this.lastCall + 1200 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastCall = Date.now();
      const res = await this.fetch(API + path, { ...opts, headers: this.headers(opts.headers), signal: AbortSignal.timeout(15000) });
      this.saveCookies(res);
      return res;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  async login() {
    if (!this.configured) throw new VRChatError('not-configured', 'VRChat linking is not set up on this bot (no VRChat account configured).');
    if (Date.now() < this.loginBlockedUntil) throw new VRChatError('login-wait', 'VRChat asked the bot to wait before logging in again. Try later.');
    this.cookie = '';
    const basic = Buffer.from(`${encodeURIComponent(this.cfg.username)}:${encodeURIComponent(this.cfg.password)}`).toString('base64');
    const res = await this.request('/auth/user', { headers: { Authorization: 'Basic ' + basic } });
    if (res.status === 429) { this.loginBlockedUntil = Date.now() + 30 * 60 * 1000; throw new VRChatError('login-wait', 'VRChat is limiting logins. The bot will try again in 30 minutes.'); }
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) { this.loginBlockedUntil = Date.now() + 10 * 60 * 1000; throw new VRChatError('login-failed', 'The bot\'s VRChat login was refused: check VRCHAT_USERNAME and VRCHAT_PASSWORD.'); }
    if (!res.ok) throw new VRChatError('api', `VRChat login failed (${res.status}).`);
    const needs = body.requiresTwoFactorAuth || [];
    if (needs.length) {
      if (!needs.includes('totp') || !this.cfg.totpSecret) throw new VRChatError('2fa', 'The bot\'s VRChat account needs an authenticator-app 2FA secret in VRCHAT_TOTP_SECRET (email codes can\'t be automated).');
      const v = await this.request('/auth/twofactorauth/totp/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: totp(this.cfg.totpSecret) }),
      });
      const vb = await v.json().catch(() => ({}));
      if (!v.ok || !vb.verified) throw new VRChatError('2fa', 'VRChat refused the 2FA code: check VRCHAT_TOTP_SECRET and the server clock.');
    }
    log.info('Logged in to VRChat as the bot account.');
  }

  /** GET with the saved session; logs in once if the session has expired. */
  async get(path) {
    if (!this.cookie) await this.login();
    let res = await this.request(path);
    if (res.status === 401) { await this.login(); res = await this.request(path); }
    if (res.status === 404) return null;
    if (res.status === 429) throw new VRChatError('rate', 'VRChat says the bot is asking too often. Try again in a minute.');
    if (res.status === 403) throw new VRChatError('forbidden', 'VRChat says the bot\'s account isn\'t allowed to see that.');
    if (!res.ok) throw new VRChatError('api', `VRChat answered ${res.status}.`);
    return res.json();
  }

  async cached(key, ms, fn) {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ms) return hit.value;
    const value = await fn();
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value);
    return value;
  }

  /** A user's public profile, or null. `fresh` skips the cache (used when checking a link code). */
  getUser(id, fresh = false) {
    if (!USER_ID.test(id)) return Promise.resolve(null);
    if (fresh) return this.get('/users/' + id).then((u) => { this.cache.set('u:' + id, { at: Date.now(), value: u }); return u; });
    return this.cached('u:' + id, 5 * 60 * 1000, () => this.get('/users/' + id));
  }

  /** A user's public profile: bio, bio links, pronouns. VRChat no longer sends these with /users/{id}. */
  getProfile(id, fresh = false) {
    if (!USER_ID.test(id)) return Promise.resolve(null);
    const load = () => this.get('/profile/' + id);
    if (fresh) return load().then((p) => { this.cache.set('p:' + id, { at: Date.now(), value: p }); return p; });
    return this.cached('p:' + id, 5 * 60 * 1000, load);
  }

  /** The user with their profile fields filled in. If the profile can't be read, the plain user. */
  async getUserWithProfile(id, fresh = false) {
    const u = await this.getUser(id, fresh);
    if (!u) return null;
    const p = await this.getProfile(id, fresh).catch(() => null);
    return withProfile(u, p);
  }

  /** Searches by display name; returns up to `n` matches. */
  async search(name, n = 5) {
    const list = await this.cached('s:' + name.toLowerCase(), 5 * 60 * 1000, () => this.get(`/users?search=${encodeURIComponent(name)}&n=${n}`));
    return Array.isArray(list) ? list : [];
  }

  /** A group, from a grp_ ID or its short code (RBI.1836). Null if VRChat doesn't know it. */
  async findGroup(ref) {
    if (!ref) return null;
    if (ref.id) return this.cached('g:' + ref.id, 10 * 60 * 1000, () => this.get('/groups/' + ref.id));
    const list = await this.get(`/groups?query=${encodeURIComponent(ref.shortCode)}&n=100`);
    return (Array.isArray(list) ? list : []).find((g) => String(g.shortCode).toUpperCase() === ref.shortCode && String(g.discriminator) === ref.discriminator) || null;
  }

  /** A group's open instances. The bot's VRChat account must be a member, or VRChat answers 403. */
  groupInstances(groupId) {
    return this.cached('gi:' + groupId, 60 * 1000, () => this.get(`/groups/${groupId}/instances`)).then((l) => (Array.isArray(l) ? l : []));
  }

  /** People online in VRChat right now (null if VRChat doesn't say). */
  async onlineCount() {
    try {
      const n = await this.cached('visits', 60 * 1000, async () => {
        const res = await this.request('/visits');
        return res.ok ? Number(await res.text()) : null;
      });
      return Number.isFinite(n) ? n : null;
    } catch { return null; }
  }
}

export class VRChatError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

// ---------------------------------------------------------------- account linking

export class Linking {
  constructor(store, vrchat) { this.store = store; this.vrchat = vrchat; }

  link(userId) { return this.store.q('SELECT * FROM vrchat_links WHERE user_id = ?').get(userId) || null; }
  byVrc(vrcId) { return this.store.q('SELECT * FROM vrchat_links WHERE vrc_user_id = ?').get(vrcId) || null; }
  pending(userId) { return this.store.q('SELECT * FROM vrchat_pending WHERE user_id = ?').get(userId) || null; }

  /**
   * Step 1: find the VRChat account (from a profile link, a usr_ id or a display name) and give
   * the person a code to put in their bio. Returns { user, code } or { choices } when a name
   * matches several people.
   */
  async start(userId, input) {
    let vrcUser = null;
    const id = parseUserId(input);
    if (id) vrcUser = await this.vrchat.getUser(id);
    else {
      const name = String(input || '').trim();
      if (!name) throw new VRChatError('input', 'Give your VRChat profile link (vrchat.com/home/user/usr_...) or your display name.');
      const found = await this.vrchat.search(name, 5);
      const exact = found.filter((u) => u.displayName.toLowerCase() === name.toLowerCase());
      if (exact.length === 1) vrcUser = await this.vrchat.getUser(exact[0].id);
      else if (found.length) return { choices: found.map((u) => ({ id: u.id, displayName: u.displayName })) };
    }
    if (!vrcUser) throw new VRChatError('not-found', 'No VRChat account found. Paste your profile link from vrchat.com/home (it has usr_ in it).');
    const other = this.byVrc(vrcUser.id);
    if (other && other.user_id !== userId) throw new VRChatError('taken', 'That VRChat account is already linked to another Discord account. Ask a server admin if this is wrong.');
    const existing = this.pending(userId);
    const code = existing && existing.vrc_user_id === vrcUser.id && Date.now() - existing.created_at < 60 * 60 * 1000 ? existing.code : makeCode();
    this.store.q('INSERT INTO vrchat_pending (user_id, vrc_user_id, display_name, code, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET vrc_user_id = excluded.vrc_user_id, display_name = excluded.display_name, code = excluded.code, created_at = excluded.created_at')
      .run(userId, vrcUser.id, vrcUser.displayName, code, existing && existing.code === code ? existing.created_at : Date.now());
    return { user: vrcUser, code };
  }

  /** Step 2: check the code is in their bio, then save the link. */
  async verify(userId) {
    const p = this.pending(userId);
    if (!p) throw new VRChatError('no-pending', 'Start with /vrchat link first.');
    if (Date.now() - p.created_at > 60 * 60 * 1000) {
      this.store.q('DELETE FROM vrchat_pending WHERE user_id = ?').run(userId);
      throw new VRChatError('expired', 'That code expired after an hour. Run /vrchat link again for a new one.');
    }
    // The bio lives on /profile/{id} since VRChat's 2026 profile update, so read both.
    const u = this.vrchat.getUserWithProfile
      ? await this.vrchat.getUserWithProfile(p.vrc_user_id, true)
      : await this.vrchat.getUser(p.vrc_user_id, true);
    if (!u) throw new VRChatError('not-found', 'That VRChat account can\'t be found any more.');
    if (!bioHasCode(u, p.code)) throw new VRChatError('no-code', `I couldn't find **${p.code}** in your VRChat bio yet. Save it in your bio on vrchat.com/home (or in game), wait a few seconds, then press Verify again.`);
    const other = this.byVrc(u.id);
    if (other && other.user_id !== userId) throw new VRChatError('taken', 'That VRChat account was just linked to another Discord account.');
    this.store.q('INSERT INTO vrchat_links (user_id, vrc_user_id, display_name, verified_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET vrc_user_id = excluded.vrc_user_id, display_name = excluded.display_name, verified_at = excluded.verified_at')
      .run(userId, u.id, u.displayName, Date.now());
    this.store.q('DELETE FROM vrchat_pending WHERE user_id = ?').run(userId);
    return u;
  }

  unlink(userId) {
    const had = this.link(userId);
    this.store.q('DELETE FROM vrchat_links WHERE user_id = ?').run(userId);
    this.store.q('DELETE FROM vrchat_pending WHERE user_id = ?').run(userId);
    return had;
  }
}
