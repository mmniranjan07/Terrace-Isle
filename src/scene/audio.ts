/**
 * Procedural Web Audio synthesizer for Terrace Isle:
 * - Soft marimba / wooden-pop notes on block placement (pitch climbs per stack level)
 * - Soft muffled thud + tiny tap on deletion
 * - Gentle toggleable ambient coastal breeze / ocean hum
 * Zero external audio assets — unlocks lazily on user gesture.
 */

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25]; // C4 major pentatonic

const AMBIENT_CHORDS: ReadonlyArray<ReadonlyArray<number>> = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 392.0], // G6
];

const MELODY_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class CozyAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientEnabled = false;
  private musicEnabled = true;
  private weatherAudioEnabled = true;
  private rainLevel = 0;
  private windLevel = 0.2;
  private unlocked = false;

  // Ambient breeze / ocean hum / rain nodes
  private ambientGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private breezeGainNode: GainNode | null = null;
  private ambientSources: AudioBufferSourceNode[] = [];
  private ambientLfos: OscillatorNode[] = [];

  // Cozy generative music loop state
  private musicTimer: number | null = null;
  private chordIndex = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureAmbientGraph();
    this.updateAmbientGain();
    this.syncMusicLoop();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateAmbientGain();
    this.syncMusicLoop();
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (enabled) {
      this.ensureAmbientGraph();
    }
    this.updateAmbientGain();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncMusicLoop();
  }

  public setWeatherAudioEnabled(enabled: boolean): void {
    this.weatherAudioEnabled = enabled;
    if (enabled && this.unlocked) {
      this.ensureAmbientGraph();
    }
    this.updateAmbientGain();
  }

  public setWeatherIntensity(rain: number, wind: number): void {
    this.rainLevel = Math.max(0, Math.min(1, rain));
    this.windLevel = Math.max(0, Math.min(1, wind));
    this.updateAmbientGain();
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public get isWeatherAudioEnabled(): boolean {
    return this.weatherAudioEnabled;
  }

  public get isAmbientEnabled(): boolean {
    return this.ambientEnabled;
  }

  private ensureAmbientGraph(): void {
    if (this.ambientGain) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // 4-second seamless soft brown/pink-ish noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.032 * white) / 1.032;
      data[i] = lastOut * 2.8;
    }
    this.noiseBuffer = buffer;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);
    this.ambientGain = masterGain;

    // 1. Slow rolling ocean surf hum (deep low-pass noise modulated by gentle LFO)
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = buffer;
    surfSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 320;
    surfFilter.Q.value = 0.7;

    const surfMod = ctx.createGain();
    surfMod.gain.value = 0.38;

    const surfLfo = ctx.createOscillator();
    surfLfo.type = 'sine';
    surfLfo.frequency.value = 0.14; // ~7s calm wave swell
    const surfLfoDepth = ctx.createGain();
    surfLfoDepth.gain.value = 0.16;
    surfLfo.connect(surfLfoDepth);
    surfLfoDepth.connect(surfMod.gain);

    surfSrc.connect(surfFilter);
    surfFilter.connect(surfMod);
    surfMod.connect(masterGain);

    surfSrc.start();
    surfLfo.start();
    this.ambientSources.push(surfSrc);
    this.ambientLfos.push(surfLfo);

    // 2. Soft coastal breeze whisper (gentle band-pass noise drifting slowly)
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = buffer;
    breezeSrc.loop = true;
    breezeSrc.playbackRate.value = 1.18;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 640;
    breezeFilter.Q.value = 0.55;

    const breezeLfo = ctx.createOscillator();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.value = 0.09;
    const breezeFreqDepth = ctx.createGain();
    breezeFreqDepth.gain.value = 210;
    breezeLfo.connect(breezeFreqDepth);
    breezeFreqDepth.connect(breezeFilter.frequency);

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.16;
    this.breezeGainNode = breezeGain;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(masterGain);

    breezeSrc.start();
    breezeLfo.start();
    this.ambientSources.push(breezeSrc);
    this.ambientLfos.push(breezeLfo);

    // 3. Soft rainfall patter layer (dedicated crisp pink/white noise buffer)
    const rainLen = sampleRate * 2;
    const rainBuf = ctx.createBuffer(1, rainLen, sampleRate);
    const rData = rainBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < rainLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + white * 0.08;
      b1 = 0.92 * b1 + white * 0.16;
      rData[i] = (b0 + b1 + white * 0.22) * 0.9;
    }
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.45;

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    rainGain.connect(ctx.destination);
    this.rainGain = rainGain;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainSrc.start();
    this.ambientSources.push(rainSrc);
  }

  private updateAmbientGain(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.ambientGain) {
      const target =
        this.ambientEnabled && !this.muted
          ? 0.11 + (this.weatherAudioEnabled ? this.windLevel * 0.06 : 0)
          : 0.0001;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(target, now, 0.35);
    }
    if (this.breezeGainNode) {
      const bTarget = this.weatherAudioEnabled ? 0.12 + this.windLevel * 0.28 : 0.12;
      this.breezeGainNode.gain.setTargetAtTime(bTarget, now, 0.4);
    }
    if (this.rainGain) {
      const rTarget =
        !this.muted && this.weatherAudioEnabled && this.rainLevel > 0.05
          ? 0.015 + this.rainLevel * 0.095
          : 0.0001;
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(rTarget, now, 0.45);
    }
  }

  private syncMusicLoop(): void {
    const shouldPlay = this.unlocked && this.musicEnabled && !this.muted;
    if (shouldPlay && this.musicTimer === null) {
      this.playAmbientChord();
      this.musicTimer = window.setInterval(() => {
        if (!this.muted && this.musicEnabled && this.unlocked) {
          this.playAmbientChord();
        }
      }, 3600);
    } else if (!shouldPlay && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /** Soft dreamy Rhodes-style chord + occasional delicate chime note */
  private playAmbientChord(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const chord = AMBIENT_CHORDS[this.chordIndex % AMBIENT_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORDS.length;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 920;
    filter.connect(ctx.destination);

    chord.forEach((freq, i) => {
      const start = now + i * 0.18;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.02 : 0.011, start + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 3.4);
      osc.connect(g);
      g.connect(filter);
      osc.start(start);
      osc.stop(start + 3.5);
    });

    // Sparse delicate wind-chime / bell note (~65% chance)
    if (Math.random() < 0.65) {
      const note = MELODY_NOTES[Math.floor(Math.random() * MELODY_NOTES.length)];
      const mStart = now + 1.1 + Math.random() * 1.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, mStart);
      g.gain.setValueAtTime(0.0001, mStart);
      g.gain.linearRampToValueAtTime(0.016, mStart + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, mStart + 1.45);
      osc.connect(g);
      g.connect(filter);
      osc.start(mStart);
      osc.stop(mStart + 1.5);
    }
  }

  /** Cozy distant muffled thunder rumble during coastal squalls */
  public playThunder(): void {
    if (this.muted || !this.weatherAudioEnabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);
    filter.frequency.exponentialRampToValueAtTime(52, now + 2.8);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 3.2);
  }

  /** Warm marimba / wooden-pop note with soft overtone scaled by stack height */
  public playPlace(level: number, isTree = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const baseNote = PENTATONIC[Math.min(level, PENTATONIC.length - 1)];
    const fundamental = isTree ? baseNote * 1.18 : baseNote;

    // Main marimba body tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isTree ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(fundamental * 1.03, now);
    osc.frequency.exponentialRampToValueAtTime(fundamental, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isTree ? 0.085 : 0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    // Subtle wooden harmonic pop (4x overtone, short decay)
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(fundamental * (isTree ? 2.0 : 3.0), now);
    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.linearRampToValueAtTime(0.032, now + 0.004);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    overtone.connect(overGain);
    overGain.connect(ctx.destination);
    overtone.start(now);
    overtone.stop(now + 0.08);
  }

  /** Soft muffled wooden thud on deletion */
  public playRemove(level: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const base = 155 + Math.min(level, 5) * 14;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base * 1.25, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.12);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.12);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Gentle soft chime for Undo / Redo / Clear */
  public playSoftTick(rising = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(rising ? 330 : 293.66, now);
    osc.frequency.exponentialRampToValueAtTime(
      rising ? 392 : 246.94,
      now + 0.09,
    );

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Warm hollow wooden-plank pop for bridge segments */
  public playBridgePlace(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.075);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Gentle ascending celebratory chord when discovering a new outer island */
  public playDiscoveryFanfare(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6

    notes.forEach((freq, i) => {
      const start = now + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.085, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  /** Sparkling golden chime arpeggio when claiming a treasure chest */
  public playTreasureChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 783.99, 987.77, 1318.51]; // E5 G5 B5 E6

    notes.forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.095, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  /** Crisp uplifting bell chime when a mini-quest auto-completes or is claimed */
  public playQuestComplete(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880.0, 1174.66]; // D5 A5 D6

    notes.forEach((freq, i) => {
      const start = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  }

  /** Warm two-tone coin chime when unlocking a new item in the Build Store */
  public playPurchase(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [783.99, 1046.5]; // G5 C6

    notes.forEach((freq, i) => {
      const start = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.ambientSources.forEach((s) => {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    });
    this.ambientLfos.forEach((l) => {
      try {
        l.stop();
      } catch {
        // already stopped
      }
    });
    this.ambientSources.length = 0;
    this.ambientLfos.length = 0;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
