// The queue for one server: what's playing, what's next, loop modes. No Discord code here.
import crypto from 'node:crypto';

export class Queue {
  constructor(max = 200) { this.tracks = []; this.current = null; this.loop = 'off'; this.max = max; this.history = []; }

  add(tracks, next = false) {
    const room = this.max - this.tracks.length;
    const added = tracks.slice(0, Math.max(0, room));
    if (next) this.tracks.unshift(...added); else this.tracks.push(...added);
    return { added: added.length, dropped: tracks.length - added.length };
  }

  /** Moves to the next track, following the loop mode. Returns it, or null at the end. */
  advance() {
    if (this.current) {
      this.history.push(this.current);
      if (this.history.length > 20) this.history.shift();
      if (this.loop === 'track') return this.current;
      if (this.loop === 'queue') this.tracks.push(this.current);
    }
    this.current = this.tracks.shift() || null;
    return this.current;
  }

  skipTo(index) {
    if (index < 1 || index > this.tracks.length) return null;
    this.tracks.splice(0, index - 1);
    if (this.loop === 'track') this.loop = 'off';
    return this.tracks[0];
  }

  remove(index) { return index >= 1 && index <= this.tracks.length ? this.tracks.splice(index - 1, 1)[0] : null; }

  move(from, to) {
    if (from < 1 || from > this.tracks.length || to < 1 || to > this.tracks.length) return false;
    const [t] = this.tracks.splice(from - 1, 1);
    this.tracks.splice(to - 1, 0, t);
    return true;
  }

  shuffle() {
    for (let i = this.tracks.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [this.tracks[i], this.tracks[j]] = [this.tracks[j], this.tracks[i]]; }
  }

  clear() { this.tracks = []; }

  totalSeconds() { return this.tracks.reduce((a, t) => a + (t.duration || 0), 0); }
}
