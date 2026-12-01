class QuizSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.14,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBuzz() {
    this.playTone(880, 0.12, 'triangle', 0.18, 0);
    this.playTone(1318.5, 0.2, 'triangle', 0.16, 0.06);
  }

  playPanelHit(stepIndex: number) {
    const base = 523.25; // C5
    const semitones = Math.min(stepIndex, 14);
    const freq = base * Math.pow(2, semitones / 12);
    this.playTone(freq, 0.09, 'sine', 0.12, 0);
  }

  playCorrect() {
    // Classic Japanese quiz chime "ピンポンピンポン"
    this.playTone(987.77, 0.16, 'sine', 0.16, 0);     // B5
    this.playTone(783.99, 0.24, 'sine', 0.16, 0.12);  // G5
    this.playTone(987.77, 0.16, 'sine', 0.16, 0.26);  // B5
    this.playTone(1318.51, 0.38, 'sine', 0.18, 0.38); // E6
  }

  playWrong() {
    this.playTone(170, 0.18, 'sawtooth', 0.12, 0);
    this.playTone(145, 0.3, 'sawtooth', 0.14, 0.16);
  }

  playTick(urgent = false) {
    this.playTone(urgent ? 1046.5 : 740, 0.045, 'square', urgent ? 0.06 : 0.035, 0);
  }

  playCountdown() {
    this.playTone(660, 0.09, 'sine', 0.09, 0);
  }
}

export const soundEngine = new QuizSoundEngine();
