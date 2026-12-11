import test from 'node:test';
import assert from 'node:assert/strict';
import { xpForNext, totalXpFor, levelFromXp, progressBar, Levels } from '../src/core/levels.js';
import { tempStore } from './helpers.js';

test('level curve matches the MEE6 formula', () => {
  assert.equal(xpForNext(0), 100);
  assert.equal(xpForNext(1), 155);
  assert.equal(xpForNext(10), 1100);
  assert.equal(totalXpFor(0), 0);
  assert.equal(totalXpFor(2), 255);
});

test('levelFromXp is the inverse of totalXpFor', () => {
  for (const l of [0, 1, 2, 5, 17, 60]) {
    assert.equal(levelFromXp(totalXpFor(l)).level, l);
    if (l > 0) assert.equal(levelFromXp(totalXpFor(l) - 1).level, l - 1);
  }
  const r = levelFromXp(totalXpFor(3) + 40);
  assert.deepEqual([r.level, r.into, r.needed], [3, 40, xpForNext(3)]);
});

test('progress bar has the right width', () => {
  assert.equal([...progressBar(50, 100, 10)].length, 10);
});

test('message XP respects the cooldown and reports level-ups', () => {
  const { store, done } = tempStore();
  try {
    const lv = new Levels(store);
    const s = { ...store.settings('g').levels, xpMin: 100, xpMax: 100, cooldownSec: 60 };
    const a = lv.onMessage('g', 'u', 1_000_000, s);
    assert.equal(a.gained, 100);
    assert.equal(a.after, 1);
    assert.equal(lv.onMessage('g', 'u', 1_000_000 + 30_000, s), null, 'inside the cooldown gives nothing');
    assert.ok(lv.onMessage('g', 'u', 1_000_000 + 61_000, s));
    assert.equal(lv.rank('g', 'u').xp, 200);
  } finally { done(); }
});

test('leaderboard order, ranks and rewards', () => {
  const { store, done } = tempStore();
  try {
    const lv = new Levels(store);
    lv.setXp('g', 'a', 500); lv.setXp('g', 'b', 2000); lv.setXp('g', 'c', 50); lv.setXp('h', 'a', 9999);
    assert.deepEqual(lv.leaderboard('g').map((r) => r.user_id), ['b', 'a', 'c']);
    assert.equal(lv.rank('g', 'a').rank, 2);
    assert.equal(lv.count('g'), 3);
    lv.addReward('g', 1, 'r1'); lv.addReward('g', 5, 'r5');
    const lvB = levelFromXp(2000).level;
    assert.ok(lvB >= 5);
    assert.deepEqual(lv.rolesFor('g', lvB, true).keep.sort(), ['r1', 'r5']);
    assert.deepEqual(lv.rolesFor('g', lvB, false), { keep: ['r5'], drop: ['r1'] });
  } finally { done(); }
});
