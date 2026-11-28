export type SoundscapePreset = 'brown' | 'rain' | 'drone' | 'binaural';

export interface SoundscapePresetMeta {
  id: SoundscapePreset;
  name: string;
  subtitle: string;
}

export const SOUNDSCAPE_PRESETS: SoundscapePresetMeta[] = [
  { id: 'brown', name: 'Deep Brown', subtitle: 'Low-passed Brownian noise for uninterrupted concentration' },
  { id: 'rain', name: 'Soft Rain', subtitle: 'Dual-band filtered rainfall with gentle atmospheric swell' },
  { id: 'drone', name: 'Warm Horizon', subtitle: 'Slow-breathing harmonic A-major chord drone' },
  { id: 'binaural', name: 'Alpha Focus', subtitle: '10 Hz stereo binaural carrier (use headphones)' },
];

type StateListener = () => void;

class ProceduralSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: Array<{ stop: () => void }> = [];
  private listeners = new Set<StateListener>();

  playing = false;
  preset: SoundscapePreset = 'brown';
  volume = 0.35;

  subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.85;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tearDownGraph(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
    this.activeNodes = [];
  }

  private createNoiseBuffer(ctx: AudioContext, kind: 'brown' | 'pink', seconds = 4): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = Math.max(-1, Math.min(1, last * 3.4));
        }
      } else {
        // Paul Kellet's refined pink noise filter
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        }
      }
    }
    return buffer;
  }

  private buildPreset(ctx: AudioContext, dest: AudioNode, preset: SoundscapePreset): void {
    if (preset === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 5);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.7;

      src.connect(filter);
      filter.connect(dest);
      src.start();

      this.activeSources.push(src);
      this.activeNodes.push(src, filter);
      return;
    }

    if (preset === 'rain') {
      // Base gentle patter
      const src1 = ctx.createBufferSource();
      src1.buffer = this.createNoiseBuffer(ctx, 'pink', 5);
      src1.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.65;

      // Soft low rumble bed
      const src2 = ctx.createBufferSource();
      src2.buffer = this.createNoiseBuffer(ctx, 'brown', 5);
      src2.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.38;

      // Slow atmospheric swell LFO
      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.75;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.16;
      lfo.connect(lfoDepth);
      lfoDepth.connect(swellGain.gain);

      src1.connect(bp);
      bp.connect(swellGain);
      swellGain.connect(dest);

      src2.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(dest);

      src1.start();
      src2.start();
      lfo.start();

      this.activeSources.push(src1, src2, lfo);
      this.activeNodes.push(src1, src2, lfo, bp, lp, bedGain, swellGain, lfoDepth);
      return;
    }

    if (preset === 'drone') {
      // Warm harmonic A-major ninth pad
      const freqs = [110, 164.81, 220, 277.18, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      filter.Q.value = 1.2;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const mix = ctx.createGain();
      mix.gain.value = 0.18;

      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freqs[i];
        osc.detune.value = (i - 2) * 3.5;
        osc.connect(filter);
        osc.start();
        this.activeSources.push(osc);
        this.activeNodes.push(osc);
      }

      filter.connect(mix);
      mix.connect(dest);
      lfo.start();
      this.activeSources.push(lfo);
      this.activeNodes.push(filter, lfo, lfoGain, mix);
      return;
    }

    // Binaural 10 Hz Alpha focus (200 Hz L / 210 Hz R + whisper pink bed)
    const merger = ctx.createChannelMerger(2);
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    oscL.type = 'sine';
    oscR.type = 'sine';
    oscL.frequency.value = 200;
    oscR.frequency.value = 210;

    const toneGain = ctx.createGain();
    toneGain.gain.value = 0.24;

    oscL.connect(merger, 0, 0);
    oscR.connect(merger, 0, 1);
    merger.connect(toneGain);
    toneGain.connect(dest);

    const bed = ctx.createBufferSource();
    bed.buffer = this.createNoiseBuffer(ctx, 'brown', 4);
    bed.loop = true;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 280;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.18;

    bed.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(dest);

    oscL.start();
    oscR.start();
    bed.start();

    this.activeSources.push(oscL, oscR, bed);
    this.activeNodes.push(oscL, oscR, merger, toneGain, bed, bedFilter, bedGain);
  }

  start(preset?: SoundscapePreset): boolean {
    if (preset) this.preset = preset;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    this.tearDownGraph();
    this.buildPreset(ctx, this.masterGain, this.preset);

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume), now + 0.45);

    this.playing = true;
    this.emit();
    return true;
  }

  stop(): void {
    if (!this.ctx || !this.masterGain) {
      this.playing = false;
      this.emit();
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.3);

    this.playing = false;
    window.setTimeout(() => {
      if (!this.playing) this.tearDownGraph();
    }, 340);
    this.emit();
  }

  toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }

  setPreset(preset: SoundscapePreset): void {
    this.preset = preset;
    if (this.playing) {
      this.start(preset);
    } else {
      this.emit();
    }
  }

  setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.ctx && this.masterGain && this.playing) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volume), this.ctx.currentTime, 0.05);
    }
  }

  getWaveformSample(): Uint8Array | null {
    if (!this.analyser || !this.playing) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(arr);
    return arr;
  }
}

export const soundscapes = new ProceduralSoundscapeEngine();
