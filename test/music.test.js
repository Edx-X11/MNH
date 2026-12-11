import test from 'node:test';
import assert from 'node:assert/strict';
import { limitLength, classify, youtubeAllowed, searchPrefix, formatDuration, RADIO } from '../src/services/music/sources.js';
import { Queue } from '../src/services/music/queue.js';

test('links are sorted by source', () => {
  assert.equal(classify('https://www.youtube.com/watch?v=dQw4w9WgXcQ').kind, 'youtube');
  assert.equal(classify('https://youtu.be/dQw4w9WgXcQ').kind, 'youtube');
  assert.equal(classify('music.youtube.com/watch?v=x').kind, 'youtube');
  assert.equal(classify('https://soundcloud.com/a/b').kind, 'soundcloud');
  assert.equal(classify('https://example.com/song.mp3').kind, 'direct');
  assert.equal(classify('https://example.com/page').kind, 'page');
  assert.deepEqual(classify('lofi beats'), { kind: 'search', query: 'lofi beats' });
  for (const r of Object.values(RADIO)) assert.equal(classify(r.url).kind, 'direct', r.name);
});

test('YouTube is off unless the bot owner and the server allow it', () => {
  assert.equal(youtubeAllowed(false, true), false);
  assert.equal(youtubeAllowed(true, null), true);
  assert.equal(youtubeAllowed(true, false), false);
  assert.equal(searchPrefix(false), 'scsearch5:');
  assert.equal(searchPrefix(true), 'ytsearch5:');
});

test('durations', () => {
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatDuration(null), 'live');
});

const t = (n) => ({ title: 't' + n, url: 'u' + n, duration: 60 });

test('queue: add, next, loop modes, skip, remove, move, limit', () => {
  const q = new Queue(5);
  assert.deepEqual(q.add([t(1), t(2), t(3)]), { added: 3, dropped: 0 });
  assert.equal(q.advance().title, 't1');
  q.add([t(0)], true);
  assert.equal(q.tracks[0].title, 't0');
  q.loop = 'track';
  assert.equal(q.advance().title, 't1');
  q.loop = 'queue';
  assert.equal(q.advance().title, 't0');
  assert.equal(q.tracks.at(-1).title, 't1');
  q.loop = 'off';
  assert.deepEqual(q.add([t(7), t(8), t(9), t(10)]), { added: 2, dropped: 2 });
  assert.equal(q.skipTo(3).title, q.tracks[0].title);
  const before = q.tracks.length;
  assert.ok(q.remove(1));
  assert.equal(q.tracks.length, before - 1);
  assert.equal(q.remove(99), null);
  q.add([t(20), t(21)]);
  q.shuffle();
  assert.equal(q.totalSeconds(), q.tracks.length * 60);
  q.clear();
  assert.equal(q.tracks.length, 0);
});

test('tracks over the length limit are dropped', () => {
  const list = [{ duration: 100 }, { duration: 4000 }, { duration: null }];
  assert.equal(limitLength(list, 30).length, 2);
  assert.equal(limitLength(list, 0).length, 3);
  assert.throws(() => limitLength([{ duration: 4000 }], 30), /longer than 30 minutes/);
});
