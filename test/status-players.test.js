import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSummary, diffStatus, fetchStatus } from '../src/services/vrcstatus.js';
import { steamPlayers, PlayerHistory, sparkline, STEAMDB_CHART } from '../src/services/players.js';
import { tempStore, fakeFetch } from './helpers.js';

const summary = (over = {}) => ({
  page: { updated_at: '2026-12-11T10:00:00Z' },
  status: { indicator: 'none', description: 'All Systems Operational' },
  components: [
    { id: 'g1', name: 'Regions', group: true },
    { id: 'api', name: 'API / Website', status: 'operational', group: false },
    { id: 'eu', name: 'Europe', status: 'operational', group: false, group_id: 'g1' },
    { id: 'hidden', name: 'Rarely shown', status: 'operational', group: false, only_show_if_degraded: true },
  ],
  incidents: [], scheduled_maintenances: [], ...over,
});

test('statuspage summary is parsed', () => {
  const s = parseSummary(summary());
  assert.equal(s.indicator, 'none');
  assert.deepEqual(s.components.map((c) => [c.name, c.group]), [['API / Website', null], ['Europe', 'Regions']]);
});

test('status changes become alerts', () => {
  const a = parseSummary(summary());
  const b = parseSummary(summary({
    components: summary().components.map((c) => (c.id === 'api' ? { ...c, status: 'major_outage' } : c)),
    incidents: [{ id: 'i1', name: 'Login issues', status: 'investigating', impact: 'major', incident_updates: [{ body: 'Looking into it' }], updated_at: 'x' }],
  }));
  const ch = diffStatus(a, b);
  assert.deepEqual(ch.map((c) => c.type).sort(), ['component', 'incident-new']);
  assert.equal(ch.find((c) => c.type === 'component').to, 'major_outage');
  assert.deepEqual(diffStatus(b, a).map((c) => c.type).sort(), ['component', 'incident-resolved']);
  assert.deepEqual(diffStatus(null, a), []);
});

test('fetchStatus reads summary.json', async () => {
  const f = fakeFetch((url) => (url.endsWith('/api/v2/summary.json') ? { body: summary() } : { status: 404 }));
  const s = await fetchStatus(f);
  assert.equal(s.description, 'All Systems Operational');
});

test('Steam player count uses the Steam Web API, not SteamDB', async () => {
  const f = fakeFetch((url) => { assert.match(url, /api\.steampowered\.com.*appid=438100/); return { body: { response: { player_count: 23456, result: 1 } } }; });
  assert.equal(await steamPlayers(f), 23456);
  assert.equal(STEAMDB_CHART, 'https://steamdb.info/app/438100/charts/');
});

test('player history: peaks, series and retention', () => {
  const { store, done } = tempStore();
  try {
    const h = new PlayerHistory(store);
    const now = 100 * 86400000;
    h.record(now - 100 * 86400000, 1, 1);
    for (let i = 0; i < 24; i++) h.record(now - i * 3600000, 1000 + i, 5000 + i * 10);
    assert.equal(store.q('SELECT COUNT(*) AS n FROM player_counts').get().n, 24, 'rows older than 90 days are dropped');
    assert.equal(h.latest().steam, 1000);
    assert.equal(h.peaks(now).steam.day.v, 1023);
    const s = h.series(86400000, 4, 'steam', now);
    assert.equal(s.length, 4);
    assert.ok(s.every((v) => v != null));
    assert.ok(s[0] > s[3], 'older buckets had higher numbers in this data');
  } finally { done(); }
});

test('sparkline', () => {
  const s = sparkline([0, 5, 10, null, 10]);
  assert.equal([...s].length, 5);
  assert.equal([...s][3], ' ');
});
