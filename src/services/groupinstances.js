// A VRChat group's open instances, for a live "who's on" post in Discord.
// Read-only: MNH's VRChat account has to be a member of the group to see them, and never joins any instance.

export const GROUP_ID = /^grp_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "https://vrc.group/RBI.1836", "RBI.1836", a vrchat.com group link or a grp_ ID → { id } or { shortCode, discriminator }. */
export function parseGroupRef(text) {
  const t = String(text || '').trim();
  const id = t.match(/grp_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (id) return { id: id[0].toLowerCase() };
  const code = t.replace(/^https?:\/\/(www\.)?vrc\.group\//i, '').replace(/\/+$/, '').match(/^([A-Za-z0-9]{3,6})\.(\d{4})$/);
  return code ? { shortCode: code[1].toUpperCase(), discriminator: code[2] } : null;
}

const ACCESS = { public: 'Group Public', plus: 'Group+', members: 'Group only' };
const REGIONS = { us: 'US West', use: 'US East', eu: 'Europe', jp: 'Japan' };

/** Who can join and which region, from an instance ID like 12345~group(grp_…)~groupAccessType(plus)~region(eu). */
export function instanceInfo(instanceId) {
  const tag = (name) => (String(instanceId).match(new RegExp(`~${name}\\(([^)]*)\\)`)) || [])[1];
  return { access: ACCESS[tag('groupAccessType')] || 'Group', region: REGIONS[tag('region')] || null };
}

/** The VRChat website's launch page for an instance: opens VRChat there, or shows the world if it's closed. */
export function launchUrl(worldId, instanceId) {
  return `https://vrchat.com/home/launch?worldId=${encodeURIComponent(worldId)}&instanceId=${encodeURIComponent(instanceId)}`;
}

/** Turns VRChat's list into what the post shows, busiest first, and a signature to tell whether it changed. */
export function describeInstances(list) {
  const rows = (Array.isArray(list) ? list : [])
    .map((i) => {
      const worldId = i.world?.id || String(i.location || '').split(':')[0];
      const instanceId = i.instanceId || String(i.location || '').split(':').slice(1).join(':');
      if (!/^wrld_/.test(worldId) || !instanceId) return null;
      const people = Number(i.memberCount) || 0;
      const { access, region } = instanceInfo(instanceId);
      return { world: String(i.world?.name || 'A world').slice(0, 80), people, access, region, url: launchUrl(worldId, instanceId), key: `${worldId}:${instanceId}` };
    })
    .filter(Boolean)
    .sort((a, b) => b.people - a.people || a.world.localeCompare(b.world));
  const total = rows.reduce((n, r) => n + r.people, 0);
  const signature = rows.map((r) => `${r.key}=${r.people}`).join('|');
  return { rows, total, signature };
}

/** The post's text: one line per instance, short enough for an embed. */
export function instanceLines(rows, max = 15) {
  const lines = rows.slice(0, max).map((r) => `🐑 **${r.people}** in [${r.world.replace(/[[\]]/g, '')}](${r.url}) · ${r.access}${r.region ? ` · ${r.region}` : ''}`);
  if (rows.length > max) lines.push(`…and ${rows.length - max} more.`);
  return lines.join('\n');
}
