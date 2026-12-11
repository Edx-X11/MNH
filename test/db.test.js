import test from 'node:test';
import assert from 'node:assert/strict';
import { tempStore } from './helpers.js';

test('settings merge with defaults and save', () => {
  const { store, done } = tempStore();
  try {
    const s = store.settings('g');
    assert.equal(s.levels.enabled, true);
    store.updateSettings('g', 'welcome', { enabled: true, channelId: '1' });
    assert.equal(store.settings('g').welcome.channelId, '1');
    assert.equal(store.settings('g').levels.xpMin, s.levels.xpMin, 'other sections untouched');
    assert.equal(store.settings('other').welcome.channelId, s.welcome.channelId, 'servers are separate');
  } finally { done(); }
});

test('export and delete a user; leaving a server removes its data', () => {
  const { store, done } = tempStore();
  try {
    store.q('INSERT INTO levels (guild_id, user_id, xp) VALUES (?, ?, ?)').run('g', 'u', 100);
    store.q('INSERT INTO vrchat_links (user_id, vrc_user_id, display_name, verified_at) VALUES (?, ?, ?, ?)').run('u', 'usr_x', 'Rose', 1);
    store.q('INSERT INTO warnings (guild_id, user_id, mod_id, reason, created_at) VALUES (?, ?, ?, ?, ?)').run('g', 'u', 'm', 'spam', 1);
    store.q('INSERT INTO reminders (user_id, text, due_at) VALUES (?, ?, ?)').run('u', 'tea', 5);
    const e = store.exportUser('u');
    assert.equal(e.levels[0].xp, 100);
    assert.equal(e.vrchat.display_name, 'Rose');
    assert.equal(e.warnings.length, 1);
    assert.equal(e.reminders[0].text, 'tea');
    store.deleteUser('u');
    const after = store.exportUser('u');
    assert.deepEqual([after.levels.length, after.vrchat, after.reminders.length], [0, null, 0]);
    assert.equal(after.warnings.length, 1, 'warnings stay with the server by default');
    store.forgetGuild('g');
    assert.equal(store.exportUser('u').warnings.length, 0);
    store.set('k', { a: 1 }); assert.deepEqual(store.get('k'), { a: 1 }); store.del('k'); assert.equal(store.get('k'), undefined);
  } finally { done(); }
});
