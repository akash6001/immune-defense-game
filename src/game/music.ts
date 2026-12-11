// Procedural background music: two original pieces, written as note data and played by
// small Web Audio instruments (felt piano, electric piano, marimba, soft flute, strings,
// pads, bass and brushed drums) through a shared reverb, so the game still ships without
// any audio files.
//
// - "Resting Pulse" (menus): slow and calm. A felt piano rolls over warm pads, a soft
//   flute sings now and then, and a faint heartbeat keeps time.
// - "Patrol" (levels): a relaxed groove. Just keys and pads while the vessel is clear;
//   brushed drums, bass and a marimba pattern join while germs are on the field; strings,
//   the flute melody and tom fills lift it on the final wave or when the organ is in danger.
//
// The engine works on any BaseAudioContext, so the same code can render a preview offline.

export type TrackId = 'menu' | 'level';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** [step within the bar (0-15), MIDI note, length in steps] */
type Note = [number, number, number];

interface Chord {
  /** Upper voicing (MIDI notes). */
  v: number[];
  /** Bass note (MIDI). */
  b: number;
  /** A second bass tone for moving bass lines (usually the fifth). */
  f: number;
}

const ch = (v: number[], b: number, f: number): Chord => ({ v, b, f });

// ------------------------------------------------------------------ "Patrol" (levels)

const AM9 = ch([60, 64, 67, 71], 45, 52);
const FMAJ9 = ch([57, 60, 64, 67], 41, 48);
const C69 = ch([55, 57, 62, 64], 36, 43);
const G_B = ch([59, 62, 67, 69], 47, 50);
const DM9 = ch([53, 57, 60, 64], 38, 45);
const EM7 = ch([55, 59, 62, 64], 40, 47);
const FMAJ7 = ch([57, 60, 64, 69], 41, 48);
const G6 = ch([59, 62, 64, 67], 43, 50);

const PATROL = {
  bpm: 92,
  /** 16 bars, one chord per bar: A (twice) then B (twice). */
  chords: [AM9, FMAJ9, C69, G_B, AM9, FMAJ9, C69, G_B, DM9, EM7, FMAJ7, G6, DM9, EM7, FMAJ7, G6],
  /** The flute melody, one phrase per bar. */
  melody: [
    [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
    [[0, 72, 6], [6, 74, 2], [8, 76, 8]],
    [[0, 79, 4], [4, 76, 4], [8, 74, 4], [12, 76, 4]],
    [[0, 74, 8], [8, 71, 4], [12, 74, 4]],
    [[0, 76, 4], [4, 81, 4], [8, 79, 4], [12, 76, 4]],
    [[0, 77, 4], [4, 76, 4], [8, 72, 8]],
    [[0, 74, 4], [4, 76, 4], [8, 79, 6], [14, 81, 2]],
    [[0, 79, 12], [12, 74, 4]],
    [[0, 77, 6], [6, 76, 2], [8, 74, 4], [12, 72, 4]],
    [[0, 71, 6], [6, 74, 2], [8, 79, 8]],
    [[0, 81, 4], [4, 79, 4], [8, 77, 4], [12, 76, 4]],
    [[0, 74, 8], [8, 76, 4], [12, 79, 4]],
    [[0, 81, 6], [6, 79, 2], [8, 77, 4], [12, 74, 4]],
    [[0, 76, 6], [6, 74, 2], [8, 71, 8]],
    [[0, 72, 4], [4, 74, 4], [8, 76, 4], [12, 77, 4]],
    [[0, 79, 6], [6, 76, 2], [8, 74, 4], [12, 71, 4]],
  ] as Note[][],
  /** Electric piano comping: [step, length, velocity]. */
  compCalm: [[0, 6, 1], [6, 10, 0.75]],
  compBusy: [[0, 3, 1], [6, 4, 0.8], [10, 2, 0.6], [14, 2, 0.7]],
  /** Bass line: [step, which tone (0 root, 1 second tone, 2 octave), length]. */
  bassLine: [[0, 0, 5], [6, 0, 2], [8, 1, 4], [12, 2, 2], [14, 1, 2]],
  /** Marimba pattern: [step, chord tone, velocity]; a second pattern for alternate loops. */
  mallet: [[0, 0, 1], [3, 1, 0.7], [6, 2, 0.8], [8, 3, 0.9], [10, 2, 0.7], [13, 1, 0.8]],
  mallet2: [[0, 3, 1], [2, 2, 0.6], [6, 1, 0.8], [8, 0, 0.9], [11, 2, 0.7], [14, 3, 0.7]],
};

// ------------------------------------------------------------------ "Resting Pulse" (menus)

const DMAJ9 = ch([54, 57, 61, 64], 38, 45);
const BM9 = ch([50, 54, 57, 61], 35, 42);
const GMAJ9 = ch([54, 57, 59, 62], 43, 50);
const ASUS = ch([57, 62, 64, 69], 45, 52);
const AMAJ = ch([57, 61, 64, 69], 45, 52);
const EM9 = ch([55, 59, 62, 66], 40, 47);
const FSM7 = ch([57, 61, 64, 66], 42, 49);
const GMAJ7 = ch([55, 59, 62, 66], 43, 50);
const A6 = ch([57, 61, 64, 66], 45, 52);

const RESTING = {
  bpm: 70,
  /** 16 bars; most chords last two bars. */
  chords: [DMAJ9, DMAJ9, BM9, BM9, GMAJ9, GMAJ9, ASUS, AMAJ, EM9, EM9, FSM7, FSM7, GMAJ7, GMAJ7, A6, AMAJ],
  /** Felt piano 8th notes, as indexes into the chord tones (and the octave above). */
  arpUp: [0, 2, 1, 3, 2, 4, 3, 5],
  arpDown: [6, 4, 5, 3, 4, 2, 3, 1],
  /** Flute melody for the second half of every loop. */
  melodyB: [
    [[0, 78, 8], [8, 76, 4], [12, 74, 4]],
    [[0, 71, 12], [12, 74, 4]],
    [[0, 73, 8], [8, 76, 8]],
    [[0, 81, 8], [8, 78, 8]],
    [[0, 78, 6], [6, 79, 2], [8, 81, 8]],
    [[0, 83, 8], [8, 81, 4], [12, 78, 4]],
    [[0, 76, 12], [12, 73, 4]],
    [[0, 76, 16]],
  ] as Note[][],
  /** And for the first half of every other loop. */
  melodyA: [
    [[0, 69, 4], [4, 73, 4], [8, 76, 8]],
    [[0, 78, 8], [8, 76, 8]],
    [[0, 74, 8], [8, 73, 4], [12, 71, 4]],
    [[0, 73, 12], [12, 69, 4]],
    [[0, 71, 4], [4, 74, 4], [8, 78, 8]],
    [[0, 81, 8], [8, 79, 4], [12, 78, 4]],
    [[0, 76, 8], [8, 74, 8]],
    [[0, 73, 16]],
  ] as Note[][],
};

export class MusicEngine {
  readonly ctx: BaseAudioContext;
  /** Intensity the game asks for: 0 calm, 1 fighting, 2 final wave or danger. Applied at the next bar. */
  intensity = 0;
  track: TrackId | null = null;
  private bus: GainNode;
  private verb: GainNode;
  private muffle: BiquadFilterNode;
  private noise: AudioBuffer;
  private pending: TrackId | null = null;
  private switchAt = 0;
  private level = 0;
  private step = 0;
  /** Start time of the next step. */
  private t = 0;
  private seed = 12345;

  constructor(ctx: BaseAudioContext, dest: AudioNode) {
    this.ctx = ctx;
    // voices -> bus -> muffle (for pause) -> gentle compressor -> trim -> dest
    //        \-> verb (send) -> reverb -> muffle
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 16000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;
    const trim = ctx.createGain();
    trim.gain.value = 0.7;
    this.bus.connect(this.muffle);
    this.muffle.connect(comp);
    comp.connect(trim);
    trim.connect(dest);
    // a soft hall reverb that everything shares
    this.verb = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = this.impulse(2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 7000;
    this.verb.connect(conv);
    conv.connect(warm);
    warm.connect(wet);
    wet.connect(this.bus);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = this.rand() * 2 - 1;
  }

  /** Deterministic random numbers, so offline previews sound like the game. */
  private rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** A stereo hall impulse: a few early reflections, then a tail that darkens as it fades. */
  private impulse(seconds: number): AudioBuffer {
    const c = this.ctx;
    const sr = c.sampleRate;
    const n = Math.floor(sr * seconds);
    const buf = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const x = this.rand() * 2 - 1;
        // the tail gets darker over time, like sound absorbed by the air and walls
        const a = 0.75 * Math.exp(-t / 0.9) + 0.08;
        lp += a * (x - lp);
        const env = t < 0.012 ? t / 0.012 : Math.exp(-(t - 0.012) / 0.42);
        d[i] = lp * env;
      }
      const taps = ch === 0 ? [0.017, 0.029, 0.041, 0.057] : [0.021, 0.033, 0.047, 0.063];
      taps.forEach((tt, k) => {
        const i = Math.floor(tt * sr);
        if (i < n) d[i] += (0.5 - k * 0.09) * (ch === 0 ? 1 : -1);
      });
    }
    return buf;
  }

  private get bpm() {
    return this.track === 'level' ? PATROL.bpm : RESTING.bpm;
  }

  private get sd() {
    return 60 / this.bpm / 4;
  }

  /** Switch pieces with a short fade. `now` is the context's current time. */
  setTrack(id: TrackId | null, now: number) {
    if (this.pending === null && id === this.track) return;
    if (this.pending !== null && id === this.pending) return;
    const g = this.bus.gain;
    if (this.track === null) {
      this.begin(id, now + 0.05);
      return;
    }
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 0.6);
    this.pending = id;
    this.switchAt = now + 0.65;
    if (id === null) this.pending = null;
    if (id === null) this.track = null;
  }

  private begin(id: TrackId | null, at: number) {
    this.track = id;
    this.pending = null;
    this.step = 0;
    this.level = this.intensity;
    this.t = at;
    if (!id) return;
    const g = this.bus.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(0, at);
    // the menu piece sits a little quieter than the level piece
    g.linearRampToValueAtTime(id === 'menu' ? 0.8 : 1, at + 1.5);
  }

  /** Muffle the music while the game is paused. */
  setMuffled(on: boolean, now: number) {
    this.muffle.frequency.setTargetAtTime(on ? 600 : 16000, now, 0.15);
  }

  /**
   * Schedule every step that starts before `until`. With `silent`, time moves on but no
   * notes are made (music switched off), so turning it back on picks up in time.
   */
  scheduleUntil(until: number, now: number, silent = false) {
    if (this.pending !== null && now >= this.switchAt) this.begin(this.pending, Math.max(now, this.t));
    if (!this.track) return;
    // after a stall (a hidden tab, a slow frame) skip ahead instead of playing a pile-up
    if (this.t < now - 0.25) this.t = now + 0.05;
    while (this.t < until) {
      if (!silent) this.play(this.t);
      this.t += this.sd;
      this.step++;
    }
  }

  private play(t: number) {
    const bar = Math.floor(this.step / 16);
    const s = this.step % 16;
    if (s === 0) this.level = this.intensity;
    if (this.track === 'level') this.patrol(bar, s, t);
    else this.resting(bar, s, t);
  }

  /** A little human looseness in timing and touch. */
  private hum(t: number, v: number, ms = 6): [number, number] {
    return [t + (this.rand() - 0.5) * 2 * ms * 0.001, v * (0.88 + this.rand() * 0.24)];
  }

  // ----------------------------------------------------------------- the pieces

  private patrol(bar: number, s: number, t: number) {
    const P = PATROL;
    const sd = this.sd;
    const i = bar % 16;
    const loop = Math.floor(bar / 16) % 2;
    const c = P.chords[i];
    const lv = this.level;
    // a light shuffle on the off 16ths
    const sw = s % 2 === 1 ? sd * 0.14 : 0;
    if (s === 0) {
      this.pad(t, c.v, sd * 16, lv === 0 ? 0.013 : 0.011, lv === 0 ? 2000 : lv === 1 ? 2600 : 3000);
      if (lv === 2) this.strings(t, [...c.v, c.v[c.v.length - 1] + 12], sd * 16, 0.011);
    }
    // electric piano comping
    for (const [st, len, vel] of lv === 0 ? P.compCalm : P.compBusy) {
      if (st !== s) continue;
      const [tt, vv] = this.hum(t, vel);
      this.epChord(tt, c.v, len * sd, 0.075 * vv);
    }
    if (lv === 0) {
      if (s === 0) this.bass(t, c.b, sd * 15, 0.045);
      if (s % 4 === 2) this.shaker(t + sw, 0.012);
      return;
    }
    // germs on the field: the band comes in
    for (const [st, tone, len] of P.bassLine) {
      if (st !== s) continue;
      const m = tone === 0 ? c.b : tone === 1 ? c.f : c.b + 12;
      const [tt, vv] = this.hum(t, tone === 0 ? 0.055 : 0.045, 3);
      this.bass(tt, m, len * sd * 0.92, vv);
    }
    for (const [st, k, vel] of loop === 0 ? P.mallet : P.mallet2) {
      if (st !== s) continue;
      const [tt, vv] = this.hum(t + (st % 2 ? sw : 0), vel);
      this.mallet(tt, c.v[k] + 12, 0.12 * vv);
    }
    const acc = [0.5, 0.3, 0.85, 0.35][s % 4];
    this.shaker(t + sw, 0.042 * acc);
    if (s % 4 === 2) this.hat(t, 0.016);
    const fill = lv === 2 && bar % 4 === 3;
    if (s === 0 || s === 8 || (s === 10 && (lv === 2 || bar % 2 === 1))) this.kick(t, s === 0 ? 0.32 : 0.24);
    if ((s === 4 || s === 12) && !(fill && s === 12)) this.brush(t, 0.13);
    if (lv === 2) {
      if (s === 15 && !fill) this.brush(t + sw, 0.04);
      if (fill && s >= 12) this.tom(t, [196, 165, 147, 123][s - 12], 0.16 + (s - 12) * 0.02);
      if (bar % 4 === 0 && s === 0) this.boom(t, 0.14);
    }
    // the flute melody: everywhere when it's tense, in the second half of every other loop otherwise
    const sing = lv === 2 || (loop === 1 && i >= 8);
    if (sing) {
      for (const [st, m, len] of P.melody[i]) if (st === s) this.flute(t, m, len * sd, lv === 2 ? 0.075 : 0.05);
    }
  }

  private resting(bar: number, s: number, t: number) {
    const R = RESTING;
    const sd = this.sd;
    const i = bar % 16;
    const loop = Math.floor(bar / 16) % 2;
    const c = R.chords[i];
    const changed = i === 0 || R.chords[i - 1] !== c;
    if (s === 0 && changed) {
      // how many bars this chord lasts
      let n = 1;
      while (i + n < 16 && R.chords[i + n] === c) n++;
      this.pad(t, c.v, sd * 16 * n, 0.012, 1800);
      this.bass(t, c.b, sd * 16 * n - 0.1, 0.045, true);
    }
    // felt piano 8th notes, rolling up over the first bar of a chord and down over the second
    if (s % 2 === 0) {
      const tones = [...c.v, ...c.v.map((m) => m + 12)];
      const pat = changed ? R.arpUp : R.arpDown;
      const k = pat[s / 2];
      const [tt, vv] = this.hum(t, s % 4 === 0 ? 0.15 : 0.105, 8);
      this.piano(tt, tones[Math.min(k, tones.length - 1)], vv);
    }
    // a faint heartbeat: lub-dub
    if (s === 0) this.thump(t, 0.05);
    if (s === 3) this.thump(t, 0.03);
    const phrase = i < 8 ? (loop === 1 ? R.melodyA : null) : R.melodyB;
    if (phrase) for (const [st, m, len] of phrase[i % 8]) if (st === s) this.flute(t, m, len * sd, 0.045);
  }

  // ----------------------------------------------------------------- instruments

  private out(node: AudioNode, send: number, pan = 0) {
    let n: AudioNode = node;
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      n = p;
    }
    n.connect(this.bus);
    if (send > 0) {
      const g = this.ctx.createGain();
      g.gain.value = send;
      n.connect(g);
      g.connect(this.verb);
    }
  }

  /**
   * A soft felt piano: slightly stretched partials (like real strings), a filter that
   * darkens as the note fades, and a gentle hammer tick at the start.
   */
  private piano(t: number, m: number, v: number) {
    const c = this.ctx;
    const f = mtof(m);
    const decay = 1.4 + (72 - m) * 0.03;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 2.2);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.3;
    lp.frequency.setValueAtTime(Math.min(10000, f * 18), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(900, f * 4), t + 1.2);
    lp.connect(g);
    for (let k = 1; k <= 8; k++) {
      const fk = f * k * Math.sqrt(1 + 0.00035 * k * k);
      if (fk > 9000) break;
      const o = c.createOscillator();
      o.frequency.value = fk;
      if (k === 1) o.detune.value = 1.5;
      const pg = c.createGain();
      pg.gain.value = 0.8 / Math.pow(k, 1.3);
      o.connect(pg);
      pg.connect(lp);
      o.start(t);
      o.stop(t + decay * 2.2 + 0.05);
    }
    // a second, slightly detuned fundamental: the gentle beating of a piano's string pair
    const o2 = c.createOscillator();
    o2.frequency.value = f;
    o2.detune.value = -1.5;
    const g2 = c.createGain();
    g2.gain.value = 0.35;
    o2.connect(g2);
    g2.connect(lp);
    o2.start(t);
    o2.stop(t + decay * 2.2 + 0.05);
    this.out(g, 0.38, (m - 64) / 40);
    this.noiseHit(t, 'bandpass', 2600, 0.8, v * 0.12, 0.002, 0.018, 0.1, (m - 64) / 40);
  }

  /** Electric piano chord: gentle FM tines, notes rolled slightly from low to high. */
  private epChord(t: number, notes: number[], dur: number, v: number) {
    notes.forEach((m, k) => this.ep(t + k * 0.008, m, dur, v * (k === notes.length - 1 ? 1.1 : 1)));
  }

  private ep(t: number, m: number, dur: number, v: number) {
    const c = this.ctx;
    const f = mtof(m);
    const car = c.createOscillator();
    car.frequency.value = f;
    const mod = c.createOscillator();
    mod.frequency.value = f;
    const idx = c.createGain();
    idx.gain.setValueAtTime(f * 2.6, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.5);
    mod.connect(idx);
    idx.connect(car.frequency);
    const g = c.createGain();
    const end = t + Math.max(0.15, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.setTargetAtTime(v * 0.25, t + 0.01, 0.9);
    g.gain.setTargetAtTime(0.0001, end, 0.12);
    car.connect(g);
    const tine = c.createOscillator();
    tine.frequency.value = f * 7;
    const tg = c.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(v * 0.18, t + 0.002);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    tine.connect(tg);
    tine.start(t);
    tine.stop(t + 0.08);
    for (const o of [car, mod]) {
      o.start(t);
      o.stop(end + 0.8);
    }
    const mix = c.createGain();
    g.connect(mix);
    tg.connect(mix);
    this.out(mix, 0.28, -0.15);
  }

  /** Marimba: a round tone with a short, bright overtone and a soft mallet click. */
  private mallet(t: number, m: number, v: number) {
    const c = this.ctx;
    const f = mtof(m);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    const o = c.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    const o2 = c.createOscillator();
    o2.frequency.value = f * 3.98;
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(v * 0.3, t + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o2.connect(g2);
    for (const x of [o, o2]) {
      x.start(t);
      x.stop(t + 0.75);
    }
    const mix = c.createGain();
    g.connect(mix);
    g2.connect(mix);
    this.out(mix, 0.32, 0.3);
  }

  /** A soft, breathy flute with vibrato that blooms on longer notes. */
  private flute(t: number, m: number, dur: number, v: number) {
    const c = this.ctx;
    const f = mtof(m);
    const end = t + dur;
    const o = c.createOscillator();
    o.frequency.value = f;
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f;
    const o2g = c.createGain();
    o2g.gain.value = 0.35;
    o2.connect(o2g);
    const lfo = c.createOscillator();
    lfo.frequency.value = 5;
    const depth = c.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(dur > 0.45 ? 11 : 3, t + Math.min(dur, 0.6));
    lfo.connect(depth);
    depth.connect(o.detune);
    depth.connect(o2.detune);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.07);
    g.gain.setValueAtTime(v, Math.max(t + 0.07, end - 0.06));
    g.gain.setTargetAtTime(0.0001, end, 0.09);
    o.connect(g);
    o2g.connect(g);
    for (const [k, a] of [[2, 0.18], [3, 0.05]]) {
      const h = c.createOscillator();
      h.frequency.value = f * k;
      const hg = c.createGain();
      hg.gain.value = a;
      depth.connect(h.detune);
      h.connect(hg);
      hg.connect(g);
      h.start(t);
      h.stop(end + 0.6);
    }
    // a breath of air on the attack
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 2;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.03);
    bg.gain.exponentialRampToValueAtTime(v * 0.05, t + 0.2);
    bg.gain.setTargetAtTime(0.0001, end, 0.06);
    src.connect(bp);
    bp.connect(bg);
    bg.connect(g);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4800;
    g.connect(lp);
    for (const x of [o, o2, lfo]) {
      x.start(t);
      x.stop(end + 0.6);
    }
    src.start(t, this.rand() * 0.5);
    src.stop(end + 0.6);
    this.out(lp, 0.42, 0.05);
  }

  /** Warm pad: a detuned saw and triangle per note under a soft filter, slow to swell and fade. */
  private pad(t: number, notes: number[], dur: number, v: number, cutoff: number) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    lp.Q.value = 0.4;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.9);
    g.gain.setValueAtTime(v, t + Math.max(0.9, dur - 0.1));
    g.gain.setTargetAtTime(0.0001, t + dur, 0.45);
    lp.connect(g);
    for (const m of notes) {
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = det < 0 ? 'sawtooth' : 'triangle';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 2.4);
      }
    }
    this.out(g, 0.55);
  }

  /** String section swell for tense moments. */
  private strings(t: number, notes: number[], dur: number, v: number) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 0.3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.5);
    g.gain.setValueAtTime(v, t + Math.max(0.5, dur - 0.1));
    g.gain.setTargetAtTime(0.0001, t + dur, 0.3);
    lp.connect(g);
    const lfo = c.createOscillator();
    lfo.frequency.value = 4.6;
    const depth = c.createGain();
    depth.gain.value = 7;
    lfo.connect(depth);
    for (const m of notes) {
      for (const det of [-9, 0, 9]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        depth.connect(o.detune);
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 1.6);
      }
    }
    lfo.start(t);
    lfo.stop(t + dur + 1.6);
    this.out(g, 0.6, -0.2);
  }

  /** Round bass: a sine with a little warmth on top so small speakers can still hear it. */
  private bass(t: number, m: number, dur: number, v: number, soft = false) {
    const c = this.ctx;
    const f = mtof(m);
    const g = c.createGain();
    const end = t + Math.max(0.1, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (soft ? 0.25 : 0.012));
    g.gain.setTargetAtTime(v * 0.7, t + 0.05, 0.4);
    g.gain.setTargetAtTime(0.0001, end, soft ? 0.3 : 0.06);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.connect(g);
    const parts: [OscillatorType, number, number][] = [['sine', 1, 1], ['triangle', 1, 0.3], ['sine', 2, 0.18]];
    for (const [type, k, a] of parts) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f * k;
      const pg = c.createGain();
      pg.gain.value = a;
      o.connect(pg);
      pg.connect(lp);
      o.start(t);
      o.stop(end + (soft ? 1.6 : 0.5));
    }
    this.out(g, 0);
  }

  private kick(t: number, v: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.4);
    this.out(g, 0.04);
  }

  /** A soft, low heartbeat thump for the menu piece. */
  private thump(t: number, v: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.15);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.32);
    this.out(g, 0.08);
  }

  private noiseHit(t: number, filter: BiquadFilterType, freq: number, q: number, v: number, attack: number, decay: number, send: number, pan: number) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f);
    f.connect(g);
    src.start(t, this.rand() * 0.6);
    src.stop(t + attack + decay + 0.02);
    this.out(g, send, pan);
  }

  /** Brushed snare: a wash of filtered noise with a little body. */
  private brush(t: number, v: number) {
    this.noiseHit(t, 'bandpass', 2200, 0.55, v, 0.008, 0.2, 0.22, -0.1);
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.06);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.5, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.1);
    this.out(g, 0.15);
  }

  private hat(t: number, v: number) {
    this.noiseHit(t, 'highpass', 8500, 0.7, v, 0.002, 0.03, 0.08, -0.3);
  }

  private shaker(t: number, v: number) {
    this.noiseHit(t, 'highpass', 6500, 0.6, v, 0.012, 0.05, 0.12, 0.35);
  }

  private tom(t: number, f: number, v: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(f * 1.25, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.45);
    this.out(g, 0.25, (f - 160) / 200);
  }

  /** A deep, soft impact at the start of a phrase when things get tense. */
  private boom(t: number, v: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.6);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g);
    o.start(t);
    o.stop(t + 1.7);
    this.out(g, 0.3);
  }
}
