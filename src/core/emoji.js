// Reaction-role emojis: custom <:name:id> / <a:name:id> or a plain unicode emoji. Stored as the
// id for custom emojis and the emoji itself for unicode, which is what reactions report.
export function parseEmoji(text) {
  const s = String(text || '').trim();
  const custom = s.match(/^<(a?):(\w{2,32}):(\d{15,22})>$/);
  if (custom) return { key: custom[3], display: s, react: s, custom: true };
  if (/^\d{15,22}$/.test(s)) return { key: s, display: `<:e:${s}>`, react: s, custom: true };
  // a single emoji (possibly with skin tones, ZWJ sequences, variation selectors, keycaps, flags)
  if (s && s.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]️?⃣/u.test(s) && !/[\s<>]/.test(s)) {
    return { key: s.replace(/️/g, ''), display: s, react: s, custom: false };
  }
  return null;
}

/** The stored key for an emoji on a reaction event (MessageReaction.emoji). */
export const reactionKey = (emoji) => (emoji.id ? emoji.id : String(emoji.name || '').replace(/️/g, ''));
