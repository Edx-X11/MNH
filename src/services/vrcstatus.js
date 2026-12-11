// status.vrchat.com is an Atlassian Statuspage, which publishes its state as JSON.
export const STATUS_URL = 'https://status.vrchat.com';

const ICON = { operational: '🟢', degraded_performance: '🟡', partial_outage: '🟠', major_outage: '🔴', under_maintenance: '🔧' };
export const componentIcon = (status) => ICON[status] || '⚪';
export const humanStatus = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Fetches and tidies the summary: overall state, components (grouped), open incidents and maintenance. */
export async function fetchStatus(fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(STATUS_URL + '/api/v2/summary.json', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`status.vrchat.com answered ${res.status}`);
  return parseSummary(await res.json());
}

export function parseSummary(j) {
  const comps = Array.isArray(j.components) ? j.components : [];
  const groups = new Map(comps.filter((c) => c.group).map((c) => [c.id, c.name]));
  const components = comps.filter((c) => !c.group && (!c.only_show_if_degraded || c.status !== 'operational'))
    .map((c) => ({ id: c.id, name: c.name, status: c.status, group: c.group_id ? groups.get(c.group_id) || null : null }));
  return {
    indicator: j.status?.indicator || 'none',
    description: j.status?.description || 'Unknown',
    updatedAt: j.page?.updated_at || null,
    components,
    incidents: (j.incidents || []).map((i) => ({ id: i.id, name: i.name, status: i.status, impact: i.impact, url: i.shortlink || `${STATUS_URL}/incidents/${i.id}`, update: i.incident_updates?.[0]?.body || '', updatedAt: i.updated_at })),
    maintenance: (j.scheduled_maintenances || []).map((m) => ({ id: m.id, name: m.name, status: m.status, url: m.shortlink || STATUS_URL, scheduledFor: m.scheduled_for, until: m.scheduled_until })),
  };
}

/** What changed between two summaries, for status alerts. */
export function diffStatus(prev, next) {
  const changes = [];
  if (!prev) return changes;
  const before = new Map(prev.components.map((c) => [c.id, c.status]));
  for (const c of next.components) if (before.has(c.id) && before.get(c.id) !== c.status) changes.push({ type: 'component', name: c.name, from: before.get(c.id), to: c.status });
  const prevInc = new Map(prev.incidents.map((i) => [i.id, i]));
  for (const i of next.incidents) {
    const p = prevInc.get(i.id);
    if (!p) changes.push({ type: 'incident-new', incident: i });
    else if (p.status !== i.status || p.updatedAt !== i.updatedAt) changes.push({ type: 'incident-update', incident: i });
  }
  const nextIds = new Set(next.incidents.map((i) => i.id));
  for (const p of prev.incidents) if (!nextIds.has(p.id)) changes.push({ type: 'incident-resolved', incident: p });
  return changes;
}
