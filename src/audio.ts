// Small Web Audio piano sampler using Salamander Grand Piano samples (CC-BY 3.0, Alexander Holm).

const SAMPLE_NAMES = ['C', 'Ds', 'Fs', 'A'];
const SAMPLE_OFFSETS = [0, 3, 6, 9];
const SAMPLE_OCTAVES = [2, 3, 4, 5];

/** MIDI note → sample file name, every minor third from C2 to C6. */
const SAMPLES = new Map<number, string>();
for (const oct of SAMPLE_OCTAVES) {
  SAMPLE_NAMES.forEach((name, i) => SAMPLES.set(12 * (oct + 1) + SAMPLE_OFFSETS[i], `${name}${oct}`));
}
SAMPLES.set(84, 'C6');

const sampleUrl = (name: string) => `${import.meta.env.BASE_URL}samples/piano/${name}.mp3`;

export type PlayStyle = 'harmonic' | 'melodic' | 'arpeggio-block';

class Piano {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private buffers = new Map<number, AudioBuffer>();
  private raw = new Map<number, Promise<ArrayBuffer>>();
  private ready: Promise<void> | null = null;
  private active: { src: AudioBufferSourceNode; gain: GainNode }[] = [];

  /** Start fetching sample bytes early; decoding waits for an AudioContext. */
  prefetch() {
    for (const [midi, name] of SAMPLES) {
      if (!this.raw.has(midi)) this.raw.set(midi, fetch(sampleUrl(name)).then((r) => r.arrayBuffer()));
    }
  }

  /**
   * Must first be called from a user gesture (tap) — iOS only allows audio to start then.
   * The context is created synchronously so it is unlocked within the gesture.
   */
  unlock(): Promise<void> {
    if (!this.ctx) {
      // Play through the iPhone's silent switch (Safari 17+).
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';

      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 4;
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.8;
      this.out.connect(comp).connect(this.ctx.destination);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.ctx?.resume();
      });
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    this.ready ??= this.load();
    return this.ready;
  }

  private async load() {
    this.prefetch();
    const ctx = this.ctx!;
    await Promise.all(
      [...this.raw].map(async ([midi, bytes]) => {
        this.buffers.set(midi, await ctx.decodeAudioData((await bytes).slice(0)));
      }),
    );
  }

  /** True once a tap has created the audio context, so later playback needs no Start button. */
  get unlocked() {
    return this.ctx !== null;
  }

  get loaded() {
    return this.buffers.size === SAMPLES.size;
  }

  private nearest(midi: number): number {
    let best = 60;
    for (const m of this.buffers.keys()) if (Math.abs(m - midi) < Math.abs(best - midi)) best = m;
    return best;
  }

  /** Schedule one note `delay` seconds from now. */
  note(midi: number, delay = 0, duration = 1.5, velocity = 0.8) {
    const ctx = this.ctx;
    if (!ctx || !this.out || !this.loaded) return;
    const sampleMidi = this.nearest(midi);
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.get(sampleMidi)!;
    src.playbackRate.value = 2 ** ((midi - sampleMidi) / 12);

    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    const end = start + duration;
    gain.gain.setValueAtTime(velocity, start);
    gain.gain.setValueAtTime(velocity, end);
    gain.gain.exponentialRampToValueAtTime(0.001, end + 0.4);
    src.connect(gain).connect(this.out);
    src.start(start);
    src.stop(end + 0.5);

    const entry = { src, gain };
    this.active.push(entry);
    src.onended = () => (this.active = this.active.filter((e) => e !== entry));
  }

  /** Quickly fade out everything that is sounding or scheduled. */
  stop() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const { src, gain } of this.active) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.05);
      try {
        src.stop(now + 0.06);
      } catch {
        // Already stopped.
      }
    }
    this.active = [];
  }

  /**
   * Play a group of notes. Returns the time in seconds until playback finishes.
   * - harmonic: all together
   * - melodic: one after another, in the given order
   * - arpeggio-block: low to high, then all together
   */
  async play(midis: number[], style: PlayStyle, gap = 0.6): Promise<number> {
    await this.unlock();
    this.stop();
    if (style === 'harmonic') {
      midis.forEach((m) => this.note(m, 0.02, 1.8, 0.6));
      return 2;
    }
    if (style === 'melodic') {
      midis.forEach((m, i) => this.note(m, 0.02 + i * gap, gap * 1.4));
      return midis.length * gap + 0.4;
    }
    const sorted = [...midis].sort((a, b) => a - b);
    sorted.forEach((m, i) => this.note(m, 0.02 + i * 0.4, 0.5));
    const blockAt = 0.02 + sorted.length * 0.4 + 0.2;
    sorted.forEach((m) => this.note(m, blockAt, 1.8, 0.55));
    return blockAt + 2;
  }

  /** Play chords one after another, `step` seconds apart. */
  async playSequence(chords: number[][], step = 1): Promise<number> {
    await this.unlock();
    this.stop();
    chords.forEach((chord, i) => chord.forEach((m) => this.note(m, 0.02 + i * step, step * 0.95, 0.55)));
    return chords.length * step + 0.5;
  }

  /** Sound a single key, e.g. when tapped on the on-screen keyboard. */
  async tap(midi: number) {
    await this.unlock();
    this.note(midi, 0, 0.9, 0.7);
  }
}

export const piano = new Piano();
