// Tiny generated sound kit: no audio files, everything is synthesised live.

export class SoundKit {
  constructor() {
    this.enabled = true;
    this.context = null;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      this.context = new AudioCtor();
    }
    if (this.context.state === "suspended") this.context.resume();
    return this.context;
  }

  tone(freq, seconds, type = "sine", volume = 0.08, delay = 0, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  step() { this.tone(180 + Math.random() * 40, 0.05, "triangle", 0.018); }
  bump() { this.tone(95, 0.09, "square", 0.035); }
  gem() { this.tone(1180, 0.14, "sine", 0.07); this.tone(1760, 0.2, "sine", 0.05, 0.07); }
  key() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.07, i * 0.09)); }
  trap() { this.tone(320, 0.28, "sawtooth", 0.06, 0, 90); }
  hurt() { this.tone(220, 0.35, "sawtooth", 0.08, 0, 70); }
  compass() { this.tone(520, 0.3, "sine", 0.05, 0, 1040); }
  door() { this.tone(140, 0.4, "triangle", 0.09, 0, 90); this.tone(720, 0.2, "sine", 0.05, 0.25); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.08, i * 0.13)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.36, "triangle", 0.07, i * 0.16)); }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.ensure();
    return this.enabled;
  }
}
