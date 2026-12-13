export interface SoundEffects {
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  unlock(): void;
  playLaser(streak: number): void;
  playShieldCrack(): void;
  playExplosion(big?: boolean): void;
  playEmp(): void;
  playChrono(): void;
  playShieldUp(): void;
  playHullHit(): void;
  playMiss(): void;
  playBossAlert(): void;
  playVictory(): void;
  playUpgrade(): void;
}

export class WebAudioSynth implements SoundEffects {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(muted = false) {
    this.muted = muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playLaser(streak: number): void {
    const pitchBoost = Math.min(streak, 16) * 28;
    this.tone(760 + pitchBoost, 240 + pitchBoost * 0.4, 0.11, 'sawtooth', 0.09);
    this.tone(520 + pitchBoost * 1.4, 880 + pitchBoost * 1.6, 0.09, 'triangle', 0.07, 0.02);
  }

  playShieldCrack(): void {
    this.tone(420, 180, 0.16, 'square', 0.09);
    this.tone(920, 620, 0.1, 'triangle', 0.06, 0.03);
  }

  playExplosion(big = false): void {
    const dur = big ? 0.34 : 0.18;
    this.tone(big ? 160 : 210, 38, dur, 'sawtooth', big ? 0.15 : 0.09);
    this.tone(big ? 95 : 130, 28, dur * 1.1, 'triangle', big ? 0.14 : 0.08);
  }

  playEmp(): void {
    this.tone(680, 55, 0.42, 'sawtooth', 0.14);
    this.tone(340, 42, 0.48, 'sine', 0.16, 0.04);
  }

  playChrono(): void {
    this.tone(580, 190, 0.35, 'sine', 0.12);
    this.tone(870, 290, 0.35, 'triangle', 0.08, 0.05);
  }

  playShieldUp(): void {
    this.tone(330, 660, 0.18, 'triangle', 0.1);
    this.tone(495, 990, 0.2, 'sine', 0.09, 0.06);
  }

  playHullHit(): void {
    this.tone(150, 52, 0.28, 'sawtooth', 0.16);
    this.tone(110, 40, 0.32, 'square', 0.11, 0.03);
  }

  playMiss(): void {
    this.tone(220, 150, 0.09, 'square', 0.06);
  }

  playBossAlert(): void {
    this.tone(320, 480, 0.18, 'sawtooth', 0.11, 0);
    this.tone(320, 480, 0.18, 'sawtooth', 0.11, 0.22);
    this.tone(240, 560, 0.28, 'sawtooth', 0.12, 0.44);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.22, 'triangle', 0.1, i * 0.09);
    });
  }

  playUpgrade(): void {
    this.tone(440, 660, 0.12, 'triangle', 0.09);
    this.tone(660, 880, 0.15, 'sine', 0.09, 0.08);
  }
}

export const silentAudio: SoundEffects = {
  setMuted() {},
  isMuted: () => true,
  unlock() {},
  playLaser() {},
  playShieldCrack() {},
  playExplosion() {},
  playEmp() {},
  playChrono() {},
  playShieldUp() {},
  playHullHit() {},
  playMiss() {},
  playBossAlert() {},
  playVictory() {},
  playUpgrade() {},
};
