class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private rumbleSource: AudioBufferSourceNode | null = null;
  private rumbleGain: GainNode | null = null;
  private railTimer: number | null = null;
  private muted = false;
  private runningAmbience = false;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startTrainAmbience(intensity: number = 1, isMovingTrain: boolean = true) {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;

    if (!this.runningAmbience) {
      this.runningAmbience = true;

      // Low atmospheric train hum
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = 44;
      filter.type = 'lowpass';
      filter.frequency.value = 110;
      gain.gain.value = 0.055 * intensity;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = gain;

      // Soft continuous brown-noise train carriage rumble
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        ch[i] = last * 3.2;
      }
      const rumble = this.ctx.createBufferSource();
      rumble.buffer = noiseBuf;
      rumble.loop = true;

      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 135;

      const rGain = this.ctx.createGain();
      rGain.gain.value = isMovingTrain ? 0.14 * Math.min(1.3, intensity) : 0.045;

      rumble.connect(rumbleFilter);
      rumbleFilter.connect(rGain);
      rGain.connect(this.masterGain);
      rumble.start();
      this.rumbleSource = rumble;
      this.rumbleGain = rGain;

      // Rhythmic rail-joint clack-clack loop
      let beat = 0;
      this.railTimer = window.setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const pattern = [1, 0.58, 0, 0, 0.88, 0.52, 0, 0];
        const amp = pattern[beat % pattern.length];
        beat += 1;
        if (amp > 0 && this.rumbleGain && this.rumbleGain.gain.value > 0.07) {
          this.playRailClack(amp * 0.11);
        }
      }, 235);
    } else if (this.ctx) {
      if (this.droneGain) {
        this.droneGain.gain.setTargetAtTime(0.055 * intensity, this.ctx.currentTime, 0.4);
      }
      if (this.droneOsc) {
        this.droneOsc.frequency.setTargetAtTime(40 + intensity * 6, this.ctx.currentTime, 0.4);
      }
      if (this.rumbleGain) {
        this.rumbleGain.gain.setTargetAtTime(
          isMovingTrain ? 0.14 * Math.min(1.3, intensity) : 0.045,
          this.ctx.currentTime,
          0.35
        );
      }
    }
  }

  public stopAmbience() {
    this.runningAmbience = false;
    if (this.railTimer !== null) {
      clearInterval(this.railTimer);
      this.railTimer = null;
    }
    if (this.droneOsc) {
      try {
        this.droneOsc.stop();
      } catch {
        // ignore
      }
      this.droneOsc = null;
    }
    if (this.rumbleSource) {
      try {
        this.rumbleSource.stop();
      } catch {
        // ignore
      }
      this.rumbleSource = null;
    }
    this.droneGain = null;
    this.rumbleGain = null;
  }

  private playRailClack(vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(94, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.065);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playDoorSlide() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Metallic unlatch clunk
    const clunk = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(160, now);
    clunk.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    clunk.connect(cGain);
    cGain.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.11);

    // Pneumatic sliding rail hiss
    const dur = 0.55;
    const size = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const env = Math.sin((i / size) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(720, now + 0.05);
    filter.frequency.exponentialRampToValueAtTime(340, now + dur);
    filter.Q.value = 1.4;

    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.24, now + 0.05);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.04);

    hiss.connect(filter);
    filter.connect(hGain);
    hGain.connect(this.masterGain);
    hiss.start(now + 0.04);
  }

  public playFootstep() {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playJump() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playSwing() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.11);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  public playHit(brave: boolean) {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = brave ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(brave ? 260 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + (brave ? 0.19 : 0.13));
    gain.gain.setValueAtTime(brave ? 0.35 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (brave ? 0.2 : 0.14));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    if (brave) {
      const ring = this.ctx.createOscillator();
      const ringGain = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(760, now);
      ring.frequency.exponentialRampToValueAtTime(420, now + 0.22);
      ringGain.gain.setValueAtTime(0.16, now);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      ring.connect(ringGain);
      ringGain.connect(this.masterGain);
      ring.start(now);
      ring.stop(now + 0.25);
    }
  }

  public playPlayerHurt() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.28);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playInteract() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [330, 440];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.2, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.18);
    });
  }

  public playCreatureRoar(pitchScale = 1) {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc2.type = 'square';
    osc.frequency.setValueAtTime(118 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitchScale, now + 0.55);
    osc2.frequency.setValueAtTime(123 * pitchScale, now);
    osc2.frequency.exponentialRampToValueAtTime(42 * pitchScale, now + 0.55);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(150, now + 0.55);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.62);
    osc2.stop(now + 0.62);
  }

  public playVictoryChord() {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.18, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + 1.45);
    });
  }
}

export const soundEngine = new HorrorAudioEngine();
