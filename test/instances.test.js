import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGroupRef, instanceInfo, launchUrl, describeInstances, instanceLines } from '../src/services/groupinstances.js';
import { updateInstancePost } from '../src/bot/instances.js';
import { VRChatError } from '../src/services/vrchat.js';
import { tempStore } from './helpers.js';

const GRP = 'grp_7ed5e4e2-9bb9-49fc-a490-c0d9afdcc1db';
const inst = (world, n, people, access = 'plus') => ({
  instanceId: `${n}~group(${GRP})~groupAccessType(${access})~region(eu)`,
  location: `wrld_${world}:${n}~group(${GRP})~groupAccessType(${access})~region(eu)`,
  world: { id: `wrld_${world}`, name: world === 'a' ? 'Cozy [Room]' : 'Rainy City' }, memberCount: people,
});

test('group links, codes and IDs', () => {
  assert.deepEqual(parseGroupRef('https://vrc.group/RBI.1836'), { shortCode: 'RBI', discriminator: '1836' });
  assert.deepEqual(parseGroupRef(' rbi.1836 '), { shortCode: 'RBI', discriminator: '1836' });
  assert.deepEqual(parseGroupRef(`https://vrchat.com/home/group/${GRP}`), { id: GRP });
  assert.deepEqual(parseGroupRef(GRP.toUpperCase().replace('GRP_', 'grp_')), { id: GRP });
  for (const bad of ['', 'RBI', 'RBI.18', 'https://evil.example/RBI.1836x', 'grp_nope']) assert.equal(parseGroupRef(bad), null, bad);
});

test('instances are described, busiest first, with safe join links', () => {
  assert.deepEqual(instanceInfo(`1~group(${GRP})~groupAccessType(public)~region(use)`), { access: 'Group Public', region: 'US East' });
  assert.deepEqual(instanceInfo('1'), { access: 'Group', region: null });
  assert.equal(launchUrl('wrld_x', '1~region(eu)'), 'https://vrchat.com/home/launch?worldId=wrld_x&instanceId=1~region(eu)');
  const d = describeInstances([inst('a', 1, 2), inst('b', 2, 5, 'public'), { world: {}, memberCount: 3 }, null].filter((x) => x !== null));
  assert.equal(d.rows.length, 2, 'entries without a world are skipped');
  assert.equal(d.rows[0].world, 'Rainy City');
  assert.equal(d.total, 7);
  const text = instanceLines(d.rows);
  assert.match(text, /🐑 \*\*5\*\* in \[Rainy City\]\(https:\/\/vrchat\.com\/home\/launch\?worldId=wrld_b&instanceId=2/);
  assert.match(text, /\[Cozy Room\]/, 'brackets in world names can\'t break the link');
  assert.match(text, /Group Public · Europe/);
  assert.equal(describeInstances('nope').rows.length, 0);
  const many = describeInstances(Array.from({ length: 20 }, (_, i) => inst('b', i, 1)));
  assert.match(instanceLines(many.rows), /…and 5 more\./);
});

function fakeGuild(type = 0) {
  const sent = []; const edits = [];
  const message = (id) => ({ id, edit: async (p) => { edits.push(p); } });
  const messages = new Map();
  const channel = {
    id: 'c1', type,
    send: async (p) => { sent.push(p); const m = message('m' + sent.length); messages.set(m.id, m); return m; },
    messages: { fetch: async (id) => { if (!messages.has(id)) throw new Error('Unknown Message'); return messages.get(id); } },
    availableTags: [{ id: 'tag1', name: 'Hangouts' }],
    threads: { create: async ({ name, message: p, appliedTags }) => { if (type === 15 && !appliedTags) throw new Error('A tag is required'); sent.push({ name, appliedTags, ...p }); const m = message('starter'); messages.set(m.id, m); return { id: 't1', pin: async () => {}, fetchStarterMessage: async () => m }; } },
  };
  const thread = { id: 't1', archived: true, setArchived: async (v) => { thread.archived = v; }, messages: channel.messages };
  const guild = { id: 'g1', channels: { cache: new Map([['c1', channel]]), fetch: async (id) => (id === 't1' ? thread : null) } };
  return { guild, sent, edits, messages, thread };
}

test('the live post: posted once, edited only on changes, and explains a missing membership', async () => {
  const { store, done } = tempStore();
  try {
    let list = [inst('a', 1, 2)];
    let fail = null;
    const vrchat = { configured: true, groupInstances: async () => { if (fail) throw fail; return list; } };
    const ctx = { store, vrchat };
    const build = (t) => ({ embeds: [t] });
    const f = fakeGuild();
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'off', 'nothing set up');
    store.updateSettings('g1', 'vrchat', { groupId: GRP, groupName: 'RBIndustries', instancesChannelId: 'c1' });
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'posted');
    assert.match(f.sent[0].embeds[0].title, /2 people in RBIndustries instances/);
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'same', 'no change, no edit');
    list = [inst('a', 1, 3)];
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'edited');
    list = [];
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'edited');
    assert.match(f.edits.at(-1).embeds[0].description, /Nobody's in a group instance right now/);
    fail = new VRChatError('forbidden', 'no');
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'edited');
    assert.match(f.edits.at(-1).embeds[0].description, /needs to be a member of the group/);
    fail = new VRChatError('rate', 'slow down');
    await assert.rejects(updateInstancePost(ctx, f.guild, build), /slow down/, 'other errors leave the post alone');
    fail = null;
    f.messages.clear();
    assert.equal(await updateInstancePost(ctx, f.guild, build), 'posted', 'a deleted post is made again');
    assert.equal(f.sent.length, 2);
  } finally { done(); }
});

test('the live post in a forum: one post, kept up to date, reopened if archived', async () => {
  const { store, done } = tempStore();
  try {
    let list = [inst('a', 1, 1)];
    const ctx = { store, vrchat: { configured: true, groupInstances: async () => list } };
    const f = fakeGuild(15);
    store.updateSettings('g1', 'vrchat', { groupId: GRP, groupName: 'RBIndustries', instancesChannelId: 'c1' });
    assert.equal(await updateInstancePost(ctx, f.guild, (t) => ({ embeds: [t] })), 'posted');
    assert.equal(f.sent[0].name, '🐑 Live: RBIndustries instances');
    assert.deepEqual(f.sent[0].appliedTags, ['tag1'], 'a forum that requires a tag gets one');
    assert.match(f.sent[0].embeds[0].title, /1 person in/);
    list = [inst('a', 1, 4)];
    assert.equal(await updateInstancePost(ctx, f.guild, (t) => ({ embeds: [t] })), 'edited');
    assert.equal(f.thread.archived, false);
    assert.equal(f.sent.length, 1, 'no second forum post');
  } finally { done(); }
});
