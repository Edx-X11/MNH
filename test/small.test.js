import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTemplate, ordinal } from '../src/core/template.js';
import { totp, base32Decode } from '../src/core/totp.js';
import { parseEmoji, reactionKey } from '../src/core/emoji.js';
import { readConfig, configProblems } from '../src/config.js';
import { COLORS, statusColor, hex } from '../src/theme.js';

test('templates fill known keys and defuse mass mentions', () => {
  assert.equal(fillTemplate('Hi {user}, you are {countth}! {nope}', { user: '<@1>', countth: '42nd' }), 'Hi <@1>, you are 42nd! {nope}');
  assert.ok(!fillTemplate('@everyone @here', {}).includes('@everyone'));
  assert.equal(fillTemplate('x'.repeat(3000), {}).length, 2000);
});

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});

test('TOTP matches the RFC 6238 test vector', () => {
  // RFC 6238 appendix B, SHA-1, secret "12345678901234567890"
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(base32Decode(secret).toString(), '12345678901234567890');
  assert.equal(totp(secret, 59_000, 30, 8), '94287082');
  assert.equal(totp(secret, 1111111109_000, 30, 8), '07081804');
  assert.equal(totp(secret, 20000000000_000, 30, 8), '65353130');
  assert.equal(totp('gezd gnbv gy3t qojq gezd gnbv gy3t qojq', 59_000).length, 6);
});

test('emoji parsing for reaction roles', () => {
  assert.deepEqual(parseEmoji('<:rose:123456789012345678>'), { key: '123456789012345678', display: '<:rose:123456789012345678>', react: '<:rose:123456789012345678>', custom: true });
  assert.equal(parseEmoji('🎮').key, '🎮');
  assert.equal(parseEmoji('❤️').key, '❤');
  assert.equal(parseEmoji('👍🏽').key, '👍🏽');
  assert.equal(parseEmoji('hello'), null);
  assert.equal(parseEmoji('<@123>'), null);
  assert.equal(reactionKey({ id: null, name: '❤️' }), '❤');
  assert.equal(reactionKey({ id: '55', name: 'x' }), '55');
});

test('config defaults and start-up problems', () => {
  const c = readConfig({});
  assert.equal(c.music.youtube, false, 'YouTube is off unless switched on');
  assert.equal(c.web.port, 8080);
  assert.equal(c.logMessageContent, false);
  const p = configProblems(c);
  assert.ok(p.some((x) => x.includes('DISCORD_TOKEN')));
  assert.ok(p.some((x) => x.includes('SESSION_SECRET')));
  const ok = readConfig({ DISCORD_TOKEN: 't', DISCORD_CLIENT_ID: '1', WEB_ENABLED: 'false', MUSIC_YOUTUBE: 'yes' });
  assert.deepEqual(configProblems(ok), []);
  assert.equal(ok.music.youtube, true);
});

test('theme colours are E_DX Rose', () => {
  assert.equal(hex(COLORS.accent), '#e7a3ad');
  assert.equal(statusColor('none'), COLORS.success);
  assert.equal(statusColor('weird'), COLORS.accent);
});
