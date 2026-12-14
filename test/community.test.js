import test from 'node:test';
import assert from 'node:assert/strict';
import { Birthdays, validDate, todayIn, celebratedOn, daysUntil, validTimezone, formatBirthday } from '../src/core/birthdays.js';
import { Giveaways, pickWinners } from '../src/core/giveaways.js';
import { Tickets, ticketChannelName } from '../src/core/tickets.js';
import { runBirthdays } from '../src/bot/birthdayjob.js';
import { tempStore } from './helpers.js';

test('birthday dates', () => {
  assert.ok(validDate(2, 29));
  assert.ok(!validDate(2, 30) && !validDate(4, 31) && !validDate(13, 1) && !validDate(0, 1) && !validDate(1.5, 1));
  assert.equal(formatBirthday(12, 14), '14 December');
  assert.ok(validTimezone('Europe/London') && validTimezone('America/New_York'));
  assert.ok(!validTimezone('Mars/Olympus') && !validTimezone(''));
  // 23:30 UTC on 13 December is already the 14th in Tokyo, still the 13th in London
  const t = new Date('2026-12-13T23:30:00Z');
  assert.equal(todayIn('Europe/London', t).iso, '2026-12-13');
  assert.equal(todayIn('Asia/Tokyo', t).iso, '2026-12-14');
  assert.deepEqual(celebratedOn({ year: 2027, month: 2, day: 28 }), [[2, 28], [2, 29]], '29 Feb birthdays are on the 28th outside leap years');
  assert.deepEqual(celebratedOn({ year: 2028, month: 2, day: 28 }), [[2, 28]]);
  const today = { year: 2026, month: 12, day: 14 };
  assert.equal(daysUntil(today, 12, 14), 0);
  assert.equal(daysUntil(today, 12, 15), 1);
  assert.equal(daysUntil(today, 12, 13), 364);
});

test('birthdays: stored once per person, upcoming in order, deleted with their data', () => {
  const { store, done } = tempStore();
  try {
    const b = new Birthdays(store);
    b.set('1', 12, 14); b.set('2', 12, 20); b.set('3', 1, 2); b.set('1', 12, 15);
    assert.deepEqual({ ...b.get('1') }, { month: 12, day: 15 }, 'setting again changes it');
    assert.throws(() => b.set('4', 2, 30));
    const up = b.upcoming(['1', '2', '3', 'x'], { year: 2026, month: 12, day: 14 });
    assert.deepEqual(up.map((r) => [r.user_id, r.days]), [['1', 1], ['2', 6], ['3', 19]]);
    assert.deepEqual(b.today({ year: 2026, month: 12, day: 20 }), ['2']);
    assert.deepEqual({ ...store.exportUser('2').birthday }, { month: 12, day: 20 });
    store.deleteUser('2');
    assert.equal(b.get('2'), null);
  } finally { done(); }
});

function fakeGuild(people) {
  const role = { id: 'r1' };
  const members = new Map(people.map(([id, bot]) => [id, { id, displayName: 'Baa ' + id, user: { username: 'baa' + id, bot }, roles: { cache: new Set(), add: async function (r) { this.cache.add(r); }, remove: async function (r) { this.cache.delete(r); } } }]));
  for (const m of members.values()) { m.roles.add = m.roles.add.bind(m.roles); m.roles.remove = m.roles.remove.bind(m.roles); }
  return {
    id: 'g1', name: 'RBIndustries', memberCount: 3,
    roles: { cache: new Map([['r1', role]]) },
    channels: { cache: new Map([['c1', { id: 'c1' }]]) },
    members: { fetch: async (id) => { if (!members.has(id)) throw new Error('Unknown Member'); return members.get(id); } },
    _members: members,
  };
}

test('birthday job: role and one wish on the day, role off the next day', async () => {
  const { store, done } = tempStore();
  try {
    const ctx = { store, birthdays: new Birthdays(store) };
    ctx.birthdays.set('a', 12, 14); ctx.birthdays.set('bot', 12, 14); ctx.birthdays.set('gone', 12, 14); ctx.birthdays.set('b', 12, 15);
    const guild = fakeGuild([['a', false], ['bot', true], ['b', false]]);
    const posts = [];
    const post = async (ch, text, m) => { posts.push([ch.id, text, m.id]); };
    const day1 = new Date('2026-12-14T09:00:00Z');
    assert.deepEqual(await runBirthdays(ctx, guild, { post, now: day1 }), { given: [], removed: [] }, 'off until set up');
    store.updateSettings('g1', 'birthdays', { enabled: true, channelId: 'c1', roleId: 'r1', message: '🎂 Happy birthday {user} from {server}!' });
    assert.deepEqual((await runBirthdays(ctx, guild, { post, now: day1 })).given, ['a'], 'bots and people who left are skipped');
    assert.deepEqual(posts, [['c1', '🎂 Happy birthday <@a> from RBIndustries!', 'a']]);
    assert.ok(guild._members.get('a').roles.cache.has('r1'));
    await runBirthdays(ctx, guild, { post, now: new Date('2026-12-14T21:00:00Z') });
    assert.equal(posts.length, 1, 'one wish per birthday, however often the job runs');
    const day2 = await runBirthdays(ctx, guild, { post, now: new Date('2026-12-15T00:05:00Z') });
    assert.deepEqual(day2, { given: ['b'], removed: ['a'] });
    assert.ok(!guild._members.get('a').roles.cache.has('r1'));
    assert.ok(guild._members.get('b').roles.cache.has('r1'));
    store.forgetGuild('g1');
    assert.equal(ctx.birthdays.given('g1').length, 0);
  } finally { done(); }
});

test('giveaways: fair, distinct winners; ends once; rerolls skip past winners', () => {
  const { store, done } = tempStore();
  try {
    assert.deepEqual(pickWinners(['a', 'b', 'a'], 5).sort(), ['a', 'b'], 'no one wins twice');
    assert.deepEqual(pickWinners([], 3), []);
    const counts = { a: 0, b: 0, c: 0 };
    for (let n = 0; n < 3000; n++) counts[pickWinners(['a', 'b', 'c'], 1)[0]]++;
    for (const v of Object.values(counts)) assert.ok(v > 850 && v < 1150, 'roughly equal chances: ' + JSON.stringify(counts));
    const g = new Giveaways(store);
    const id = g.create({ guildId: 'g1', channelId: 'c1', hostId: 'h', prize: 'Nitro', winners: 1, endsAt: 1000 });
    g.setMessage(id, '555555555555555555');
    assert.equal(g.byMessage('g1', '555555555555555555').id, id);
    assert.equal(g.byMessage('g2', '555555555555555555'), null, 'only in its own server');
    assert.equal(g.toggle(id, 'a'), true); assert.equal(g.toggle(id, 'b'), true); assert.equal(g.toggle(id, 'b'), false); assert.equal(g.toggle(id, 'c'), true);
    assert.equal(g.count(id), 2);
    assert.deepEqual(g.due(500), []);
    assert.equal(g.due(1000).length, 1);
    const w = g.end(id, () => 0);
    assert.deepEqual(w, ['a']);
    assert.equal(g.end(id), null, 'ends only once');
    assert.deepEqual(g.due(2000), []);
    assert.deepEqual(g.reroll(id, 1), ['c']);
    assert.deepEqual(g.reroll(id, 1), [], 'everyone has won');
    assert.deepEqual(g.get(id).winner_ids, ['a', 'c']);
    assert.equal(store.exportUser('c').giveawayEntries[0].prize, 'Nitro');
    store.forgetGuild('g1');
    assert.equal(g.get(id), null);
    assert.equal(store.q('SELECT COUNT(*) AS n FROM giveaway_entries').get().n, 0);
  } finally { done(); }
});

test('tickets: one open ticket each, closed once, safe channel names', () => {
  const { store, done } = tempStore();
  try {
    assert.equal(ticketChannelName('Māddie!!', 7), 'ticket-maddie-7');
    assert.equal(ticketChannelName('', 2), 'ticket-member-2');
    assert.equal(ticketChannelName('ØØØ', 3), 'ticket-member-3');
    const t = new Tickets(store);
    assert.equal(t.nextId(), 1);
    t.open('g1', 'u1', 'ch1');
    assert.equal(t.openFor('g1', 'u1').channel_id, 'ch1');
    assert.equal(t.openFor('g2', 'u1'), null);
    assert.equal(t.nextId(), 2);
    assert.equal(t.openCount('g1'), 1);
    assert.equal(t.close('ch1', 'staff'), true);
    assert.equal(t.close('ch1', 'staff'), false);
    assert.equal(t.openFor('g1', 'u1'), null);
    assert.equal(store.exportUser('u1').tickets.length, 1);
    store.forgetGuild('g1');
    assert.equal(t.byChannel('ch1'), null);
  } finally { done(); }
});
