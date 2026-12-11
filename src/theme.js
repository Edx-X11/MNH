// E_DX Rose (https://github.com/Edx-X11/E_DX-Rose) colours for embeds and the website.
export const ROSE = {
  night0: 0x0f080c, night1: 0x160c12, night2: 0x24131b, night3: 0x331a26, night4: 0x4a2735,
  petal0: 0x9e8c99, petal1: 0xb9a0a7, petal2: 0xf1dfe3, petal3: 0xfff4f6,
  bloom0: 0xc46b78, bloom1: 0xe7a3ad, bloom2: 0xf3c1c9,
  storm: 0xc45478, red: 0xec7a98, amber: 0xf0a359, green: 0x8fd6a5, cyan: 0x78c2c0,
  blue: 0x6694d9, sky: 0x8cb0e8, lilac: 0xb9a0f0, dusk: 0x8c6bc7, snow: 0xe0e6f5,
};
export const COLORS = {
  accent: ROSE.bloom1, info: ROSE.sky, success: ROSE.green, warning: ROSE.amber, error: ROSE.red,
  danger: ROSE.storm, level: ROSE.lilac, music: ROSE.bloom0, vrchat: ROSE.cyan, welcome: ROSE.bloom2,
};
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
/** Maps a status.vrchat.com indicator to a colour. */
export function statusColor(indicator) {
  return { none: COLORS.success, minor: COLORS.warning, major: COLORS.error, critical: COLORS.danger, maintenance: COLORS.info }[indicator] ?? COLORS.accent;
}
