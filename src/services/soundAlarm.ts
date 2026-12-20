import type { SeverityLevel } from "../types/hazard";

/**
 * Lightweight Web Audio API industrial alert tone generator.
 * Zero external MP3 dependencies, works offline inside any modern browser.
 */
class SoundAlarmService {
  private ctx: AudioContext | null = null;
  private lastPlayedMs = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(ctx: AudioContext, freqHz: number, startOffset: number, durationSec: number, gainPeak: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freqHz, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + durationSec + 0.02);
  }

  trigger(severity: SeverityLevel, muted: boolean): void {
    if (muted || severity === "safe") return;
    const now = performance.now();
    // Rate-limit audio chimes so alarms stay urgent but never grating
    const minGapMs = severity === "critical" ? 1400 : 2800;
    if (now - this.lastPlayedMs < minGapMs) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.lastPlayedMs = now;
    if (severity === "critical") {
      this.playTone(ctx, 880, 0, 0.14, 0.14);
      this.playTone(ctx, 1175, 0.17, 0.16, 0.14);
      this.playTone(ctx, 880, 0.36, 0.18, 0.12);
    } else if (severity === "high") {
      this.playTone(ctx, 660, 0, 0.14, 0.1);
      this.playTone(ctx, 520, 0.18, 0.18, 0.08);
    } else {
      this.playTone(ctx, 440, 0, 0.12, 0.06);
    }
  }
}

export const soundAlarm = new SoundAlarmService();
