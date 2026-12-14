// Small HTML helpers for the website: escaping, the page frame, SVG charts and a tiny Markdown reader.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Switches between E_DX Rose (dark) and Rose Dawn (light). site.css shows only the one that changes the current look.
const THEME_LINKS = '<a class="theme-link to-light" href="/theme?set=light" title="Switch to the light theme" aria-label="Switch to the light theme">'
  + '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></a>'
  + '<a class="theme-link to-dark" href="/theme?set=dark" title="Switch to the dark theme" aria-label="Switch to the dark theme">'
  + '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg></a>';

/** Search engines: `seo` = { base, path, description, jsonld, canonical? } marks a public page to index; anything else is noindex. */
function seoHead(title, seo) {
  if (!seo) return '<meta name="robots" content="noindex">';
  const url = seo.canonical || seo.base.replace(/\/$/, '') + seo.path;
  const ld = seo.jsonld ? `<script type="application/ld+json">${JSON.stringify(seo.jsonld).replace(/</g, '\\u003c')}</script>` : '';
  return `<meta name="description" content="${esc(seo.description)}"><link rel="canonical" href="${esc(url)}">`
    + `<meta property="og:type" content="website"><meta property="og:site_name" content="MNH"><meta property="og:title" content="${esc(title)}">`
    + `<meta property="og:description" content="${esc(seo.description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="en_GB">`
    + `<meta name="twitter:card" content="summary">${ld}`;
}

export function page({ title, user, body, active = '', wide = false, seo = null }) {
  const nav = [['/', 'Home'], ['/status', 'VRChat status'], ['/me', 'My profile'], ['/servers', 'Servers'], ['/faq', 'FAQ'], ['/privacy', 'Privacy']]
    .map(([href, label]) => `<a href="${href}"${active === href ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const who = user
    ? `<span class="who"><img src="${esc(user.avatar)}" alt="" width="24" height="24">${esc(user.name)}</span><form method="post" action="/logout"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="link">Log out</button></form>`
    : '<a class="button" href="/login">Log in with Discord</a>';
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · MNH</title><meta name="color-scheme" content="dark light"><meta name="theme-color" content="#160c12">${seoHead(`${title} · MNH`, seo)}<link rel="stylesheet" href="/static/edx-rose.css"><link rel="stylesheet" href="/static/site.css">
<link rel="icon" href="/static/icon.svg"></head><body><header><a class="brand" href="/"><img src="/static/icon.svg" alt="" width="28" height="28">MNH</a><nav>${nav}</nav><div class="account">${THEME_LINKS}${who}</div></header>
<main${wide ? ' class="wide"' : ''}>${body}</main><footer>MNH · <a href="https://github.com/Edx-X11/MNH">source (GPL-3.0)</a> · <a href="/terms">terms</a> · <a href="/privacy">privacy</a> · <a href="/theme?set=auto">match my device's theme</a> · themed with <a href="https://github.com/Edx-X11/E_DX-Rose">E_DX Rose</a> · competing in the multiverse<br>© 2026 <a href="https://maddie.etworks.xyz/">Maddie/Matta (E_DX)</a> · part of <a href="https://etworks.xyz/">etworks.xyz</a></footer></body></html>`;
}

/** Line chart as inline SVG. `series`: [{ label, values (null = gap), cls }]. */
export function lineChart(series, { width = 720, height = 200, labels = [] } = {}) {
  const all = series.flatMap((s) => s.values).filter((v) => v != null);
  if (!all.length) return '<p class="muted">No data yet: counts are taken every 5 minutes.</p>';
  const max = Math.max(...all) * 1.08 || 1;
  const pad = { l: 56, r: 8, t: 10, b: 22 };
  const w = width - pad.l - pad.r; const h = height - pad.t - pad.b;
  const n = Math.max(...series.map((s) => s.values.length));
  const x = (i) => pad.l + (n <= 1 ? w : (i / (n - 1)) * w);
  const y = (v) => pad.t + h - (v / max) * h;
  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));
  let svg = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(series.map((s) => s.label).join(' and '))}">`;
  for (const t of ticks) svg += `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${t.toLocaleString('en-GB')}</text>`;
  labels.forEach((l, i) => { if (l) svg += `<text class="axis" x="${x(Math.round((i / Math.max(1, labels.length - 1)) * (n - 1)))}" y="${height - 4}" text-anchor="middle">${esc(l)}</text>`; });
  for (const s of series) {
    let d = ''; let pen = false;
    s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    svg += `<path class="line ${s.cls}" d="${d}"/>`;
  }
  return svg + '</svg>' + `<p class="legend">${series.map((s) => `<span class="key ${s.cls}"></span>${esc(s.label)}`).join(' ')}</p>`;
}

/** Enough Markdown for the policy files: headings, lists, bold/italic, links, paragraphs. */
export function markdown(md) {
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|\W)\*(.+?)\*(?=\W|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
  const out = []; let list = null; let para = [];
  const flush = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const li = line.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/);
    if (!line.trim()) { flush(); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{3,}:?$/.test(c))) continue;
      if (list !== 'table') { flush(); out.push('<table>'); list = 'table'; out.push(`<tr>${cells.map((c) => `<th>${inline(c)}</th>`).join('')}</tr>`); continue; }
      out.push(`<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`); continue;
    }
    if (h) { flush(); out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); continue; }
    if (li) {
      if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
      const kind = li[1] ? 'ol' : 'ul';
      if (list !== kind) { if (list) out.push(`</${list}>`); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline(li[2])}</li>`); continue;
    }
    if (list) { out.push(`</${list}>`); list = null; }
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}
