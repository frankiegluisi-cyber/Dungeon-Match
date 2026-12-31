import type { SkillId } from './types';

class DungeonAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;

    if (!this.ctx) {
      this.ctx = new Ctx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime);
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.unlocked) {
      // Play a 1-frame silent AudioBuffer for iOS Safari WebKit audio unlock
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        this.unlocked = true;
      } catch {
        // Ignore unlock errors on restricted environments
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.25,
    delay = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, filterFreq: number, gainVal = 0.2, delay = 0): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playChainStep(stepIndex: number, fever: boolean): void {
    const semitones = Math.min(stepIndex, 14);
    const base = fever ? 392 : 311.13;
    const freq = base * Math.pow(2, semitones / 12);
    this.tone(freq, freq * 1.03, 0.095, 'sine', 0.21);
    // Subtle harmonic fifth shimmer as chain grows
    if (stepIndex >= 2 || fever) {
      this.tone(freq * 1.5, freq * 1.53, 0.08, 'triangle', fever ? 0.13 : 0.08, 0.01);
    }
    if (fever && stepIndex >= 4) {
      this.tone(freq * 2, freq * 2.02, 0.09, 'sine', 0.08, 0.018);
    }
  }

  public playBacktrack(): void {
    this.tone(320, 210, 0.06, 'sine', 0.14);
  }

  public playSwordSlash(heavy = false): void {
    this.noiseBurst(heavy ? 0.18 : 0.11, heavy ? 2100 : 1800, heavy ? 0.35 : 0.22);
    this.tone(heavy ? 260 : 330, 92, heavy ? 0.19 : 0.12, 'sawtooth', heavy ? 0.26 : 0.2);
    if (heavy) {
      // Sub-punch impact
      this.tone(115, 44, 0.2, 'sine', 0.32, 0.01);
      this.tone(660, 440, 0.1, 'triangle', 0.14, 0.015);
    }
  }

  public playSkullCrunch(): void {
    this.noiseBurst(0.11, 750, 0.28);
    this.tone(170, 68, 0.14, 'square', 0.22);
  }

  public playShieldClang(): void {
    this.tone(620, 540, 0.18, 'triangle', 0.24);
    this.tone(930, 880, 0.16, 'sine', 0.16, 0.015);
  }

  public playPotionDrink(): void {
    this.tone(360, 540, 0.12, 'sine', 0.18);
    this.tone(540, 740, 0.14, 'sine', 0.18, 0.07);
  }

  public playCoinPickup(): void {
    this.tone(880, 1175, 0.08, 'sine', 0.18);
    this.tone(1175, 1568, 0.12, 'sine', 0.16, 0.055);
  }

  public playChestUnlock(): void {
    this.noiseBurst(0.06, 1400, 0.16);
    this.tone(440, 554.37, 0.12, 'triangle', 0.21, 0.02);
    this.tone(554.37, 659.25, 0.12, 'triangle', 0.21, 0.09);
    this.tone(659.25, 880, 0.24, 'sine', 0.25, 0.16);
    this.tone(1318.5, 1325, 0.28, 'sine', 0.11, 0.2);
  }

  public playSkillBlast(skillId: SkillId): void {
    if (skillId === 'fireball') {
      this.noiseBurst(0.3, 520, 0.36);
      this.tone(190, 54, 0.3, 'sawtooth', 0.28);
      this.tone(110, 40, 0.26, 'sine', 0.32, 0.015);
      this.tone(380, 180, 0.18, 'triangle', 0.14, 0.03);
    } else if (skillId === 'frost') {
      this.noiseBurst(0.18, 3200, 0.14);
      this.tone(980, 440, 0.22, 'sine', 0.22);
      this.tone(1320, 780, 0.24, 'triangle', 0.18, 0.04);
      this.tone(1760, 1480, 0.22, 'sine', 0.11, 0.08);
    } else {
      this.noiseBurst(0.16, 2600, 0.28);
      this.tone(820, 240, 0.17, 'sawtooth', 0.24);
      this.tone(1040, 340, 0.16, 'square', 0.16, 0.05);
      this.tone(130, 48, 0.18, 'sine', 0.26, 0.02);
    }
  }

  public playFeverIgnite(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.18, 'triangle', 0.21, idx * 0.055);
      this.tone(n * 1.5, n * 1.51, 0.15, 'sine', 0.1, idx * 0.055 + 0.02);
    });
    this.tone(110, 146.8, 0.28, 'sine', 0.22);
  }

  public playBossSlam(): void {
    this.noiseBurst(0.24, 280, 0.34);
    this.tone(120, 46, 0.26, 'sawtooth', 0.32);
  }

  public playHazardTick(): void {
    this.tone(220, 140, 0.14, 'square', 0.18);
  }

  public playVictoryFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.2, 'triangle', 0.22, idx * 0.08);
    });
  }

  public playDefeat(): void {
    this.tone(300, 210, 0.2, 'sawtooth', 0.2);
    this.tone(210, 130, 0.28, 'sawtooth', 0.22, 0.14);
  }

  public playSfxList(events: string[], fever: boolean): void {
    for (const ev of events) {
      switch (ev) {
        case 'slash_heavy':
          this.playSwordSlash(true);
          break;
        case 'slash':
          this.playSwordSlash(false);
          break;
        case 'skull':
          this.playSkullCrunch();
          break;
        case 'shield':
          this.playShieldClang();
          break;
        case 'potion':
          this.playPotionDrink();
          break;
        case 'coin':
          this.playCoinPickup();
          break;
        case 'chest':
          this.playChestUnlock();
          break;
        case 'fever':
          this.playFeverIgnite();
          break;
        case 'boss_slam':
          this.playBossSlam();
          break;
        case 'hazard':
          this.playHazardTick();
          break;
        case 'victory':
          this.playVictoryFanfare();
          break;
        case 'defeat':
          this.playDefeat();
          break;
        case 'skill_fireball':
          this.playSkillBlast('fireball');
          break;
        case 'skill_frost':
          this.playSkillBlast('frost');
          break;
        case 'skill_lightning':
          this.playSkillBlast('lightning');
          break;
        case 'relic':
          this.playChainStep(fever ? 11 : 9, true);
          break;
      }
    }
  }
}

export const audio = new DungeonAudio();
