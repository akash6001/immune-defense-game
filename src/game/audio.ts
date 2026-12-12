// Tiny procedural sound engine (Web Audio). No audio files needed.
import { MusicEngine, type TrackId } from './music';

type Sfx =
  | 'click' | 'spawn' | 'pop' | 'engulf' | 'kill' | 'netosis' | 'histamine' | 'organ'
  | 'wave' | 'win' | 'lose' | 'antigen' | 'memory' | 'upgrade' | 'error' | 'toxin'
  | 'infect' | 'burst' | 'apoptosis' | 'blast' | 'allergy' | 'calm' | 'alarm';

class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicGain: GainNode | null = null;
  sfxOn = true;
  musicOn = true;
  volume = 0.6;
  musicVolume = 0.8;
  private music: MusicEngine | null = null;
  private wantTrack: TrackId | null = null;
  private muffled = false;
  private intensity = 0;
  private lastPlay: Record<string, number> = {};

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicOn ? this.musicVolume : 0;
    this.musicGain.connect(this.master);
    this.music = new MusicEngine(this.ctx, this.musicGain);
    this.music.intensity = this.intensity;
    if (this.wantTrack) this.music.setTrack(this.wantTrack, this.ctx.currentTime);
    window.setInterval(() => this.tickMusic(), 40);
    // go quiet in a background tab (the game itself pauses there too)
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }

  private tickMusic() {
    const ctx = this.ctx;
    if (!ctx || !this.music || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.music.scheduleUntil(now + 0.2, now, !this.musicOn || this.musicVolume <= 0);
  }

  /** Which piece plays: 'menu', 'level', or null for silence. Safe to call every frame. */
  setTrack(id: TrackId | null) {
    if (id === this.wantTrack) return;
    this.wantTrack = id;
    if (this.music && this.ctx) this.music.setTrack(id, this.ctx.currentTime);
  }

  /** How intense the level music is: 0 calm, 1 fighting, 2 final wave or danger. */
  setIntensity(i: number) {
    this.intensity = i;
    if (this.music) this.music.intensity = i;
  }

  /** Muffle the music (while the game is paused). */
  setMuffled(on: boolean) {
    if (on === this.muffled) return;
    this.muffled = on;
    if (this.music && this.ctx) this.music.setMuffled(on, this.ctx.currentTime);
  }

  setMusicVolume(v: number) {
    this.musicVolume = v;
    this.applyMusicGain();
  }

  private applyMusicGain() {
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(this.musicOn ? this.musicVolume : 0, this.ctx.currentTime, 0.2);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    this.applyMusicGain();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest ?? this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, delay = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(this.master!);
    src.start(t);
  }

  play(s: Sfx) {
    if (!this.ctx || !this.sfxOn) return;
    const now = this.ctx.currentTime;
    const gap = s === 'pop' || s === 'engulf' || s === 'kill' ? 0.05 : 0.02;
    if ((this.lastPlay[s] ?? -1) > now - gap) return;
    this.lastPlay[s] = now;
    switch (s) {
      case 'click': this.tone(660, 0.06, 'sine', 0.08); break;
      case 'spawn': this.tone(420, 0.16, 'sine', 0.12, 1.8); break;
      case 'pop': this.tone(1300 + Math.random() * 300, 0.05, 'triangle', 0.05, 0.6); break;
      case 'engulf': this.tone(180, 0.14, 'sine', 0.12, 0.5); break;
      case 'kill': this.tone(520, 0.08, 'triangle', 0.06, 0.4); break;
      case 'netosis': this.noise(0.35, 0.18, 900, 0.8); this.tone(240, 0.3, 'sawtooth', 0.04, 0.5); break;
      case 'histamine': this.noise(0.5, 0.14, 500, 0.6); break;
      case 'toxin': this.tone(110, 0.18, 'square', 0.025, 0.8); break;
      case 'organ': this.tone(90, 0.35, 'sine', 0.3, 0.5); this.noise(0.2, 0.12, 200, 1); break;
      case 'wave': [262, 330, 392].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.08, 1, i * 0.08)); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.12, 1, i * 0.12)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.55, 'sine', 0.12, 0.98, i * 0.16)); break;
      case 'antigen': [784, 988].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.1, 1, i * 0.09)); break;
      case 'memory': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.1, 1, i * 0.1)); break;
      case 'upgrade': [523, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.1, 1, i * 0.07)); break;
      case 'error': this.tone(160, 0.12, 'square', 0.05); break;
      case 'infect': this.tone(620, 0.22, 'triangle', 0.05, 0.45); break;
      case 'burst': this.noise(0.25, 0.12, 700, 1.2); this.tone(300, 0.2, 'triangle', 0.05, 0.6); break;
      case 'apoptosis': [880, 660, 440].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.05, 0.9, i * 0.05)); break;
      case 'blast': this.noise(0.3, 0.14, 1200, 0.9); this.tone(200, 0.2, 'sawtooth', 0.03, 0.6); break;
      case 'allergy': this.noise(0.4, 0.1, 1800, 0.7); break;
      case 'calm': this.tone(392, 0.4, 'sine', 0.06, 1.25); break;
      case 'alarm': [740, 560, 740, 560].forEach((f, i) => this.tone(f, 0.14, 'square', 0.035, 1, i * 0.16)); break;
    }
  }
}

export const audio = new AudioEngine();
