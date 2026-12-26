// Procedural Web Audio API foley synthesizer (zero external assets, zero 404s).
// Scales pitch & gain subtly for natural tactile gameplay feedback.

class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.buildNoiseBuffer();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private jitter(base: number, spread = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  public playEvent(tag: string): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (tag.startsWith('Footstep_Soft')) {
      this.playThump(now, this.jitter(110, 0.1), 0.05, 0.045);
      return;
    }
    if (tag.startsWith('StairStep')) {
      this.playThump(now, this.jitter(165, 0.08), 0.065, 0.08);
      this.playNoise(now, 900, 0.035, 0.04);
      return;
    }
    if (tag.startsWith('Footstep')) {
      this.playThump(now, this.jitter(135, 0.09), 0.06, 0.065);
      this.playNoise(now, 620, 0.03, 0.025);
      return;
    }
    if (tag === 'JumpTakeoff') {
      this.playSweep(now, 150, 340, 0.14, 0.08, 'triangle');
      this.playNoise(now, 1100, 0.09, 0.04);
      return;
    }
    if (tag === 'LandImpact') {
      this.playThump(now, this.jitter(88, 0.07), 0.16, 0.16);
      this.playNoise(now, 420, 0.1, 0.09);
      return;
    }
    if (tag === 'PunchHit_L' || tag === 'PunchHit_R') {
      this.playNoise(now, this.jitter(1400, 0.1), 0.07, 0.1);
      this.playSweep(now, 210, 68, 0.11, 0.16, 'sawtooth');
      return;
    }
    if (tag === 'ButtonPressed') {
      this.playSweep(now, 580, 820, 0.08, 0.07, 'sine');
      this.playSweep(now + 0.07, 820, 980, 0.09, 0.06, 'sine');
      return;
    }
    if (tag === 'LeverToggled') {
      this.playThump(now, 180, 0.09, 0.1);
      this.playSweep(now + 0.06, 260, 140, 0.12, 0.08, 'square');
      return;
    }
    if (tag === 'DoorSwingOpen' || tag === 'DoorSwingClose' || tag === 'DoorSwing') {
      this.playNoise(now, 360, 0.24, 0.055);
      this.playSweep(now, 190, tag === 'DoorSwingClose' ? 120 : 280, 0.16, 0.06, 'triangle');
      return;
    }
    if (tag === 'ItemAttached') {
      this.playThump(now, 195, 0.1, 0.11);
      this.playSweep(now + 0.04, 320, 480, 0.09, 0.055, 'triangle');
      return;
    }
    if (tag === 'SlideStart') {
      this.playNoise(now, 780, 0.34, 0.08);
      return;
    }
    if (tag === 'LedgeGrab' || tag === 'LedgeMount') {
      this.playThump(now, 155, 0.1, 0.1);
      this.playNoise(now, 950, 0.06, 0.045);
      return;
    }
    if (tag === 'BodyImpactGround' || tag === 'HitImpulse' || tag === 'CharacterDefeated') {
      this.playThump(now, 72, 0.22, 0.22);
      this.playNoise(now, 310, 0.16, 0.14);
      return;
    }
    if (tag === 'DoorLatch') {
      this.playThump(now, 240, 0.045, 0.07);
      return;
    }
    if (tag === 'BlockGuardUp') {
      this.playNoise(now, 520, 0.07, 0.04);
      return;
    }
    if (tag === 'SlideEnd') {
      this.playNoise(now, 480, 0.1, 0.045);
      return;
    }
    if (tag === 'GetUpBalance') {
      this.playSweep(now, 140, 260, 0.14, 0.05, 'triangle');
    }
  }

  public playVictory(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      this.playSweep(now + i * 0.09, freq, freq, 0.24, 0.075, 'triangle');
    });
  }

  private playThump(start: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.35), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  private playSweep(
    start: number,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    type: OscillatorType
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), start + dur);
    }
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  private playNoise(start: number, filterFreq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.setValueAtTime(1.2, start);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.01);
  }
}

export const proceduralAudio = new ProceduralAudio();
