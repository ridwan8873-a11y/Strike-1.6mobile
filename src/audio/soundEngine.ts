import type { TeamId, UtilityWeaponId, WeaponId } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterVolume = 0.85;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private lastGrenadeVoiceAt = 0;
  private bgmAudio: HTMLAudioElement | null = null;
  private musicTimerId: number | null = null;
  private musicEnabled = true;
  private musicPlaying = false;
  private musicStep = 0;

  private computeBusGain(): number {
    if (this.masterVolume <= 0.01) return 0;
    return this.masterVolume * 1.75;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && (!this.masterBus || !this.compressor)) {
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      compressor.knee.setValueAtTime(10, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

      const masterBus = this.ctx.createGain();
      masterBus.gain.setValueAtTime(this.computeBusGain(), this.ctx.currentTime);
      masterBus.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.compressor = compressor;
      this.masterBus = masterBus;
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 2.0);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterBus || ctx.destination;
  }

  public setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterBus) {
      this.masterBus.gain.setTargetAtTime(this.computeBusGain(), this.ctx.currentTime, 0.02);
    }
    if (this.bgmAudio) {
      this.bgmAudio.volume = Math.min(Math.max(this.masterVolume * 0.75, 0), 1);
    }
  }

  private playRadioCarrier(duration = 1.2) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = 0.26;

    // Tactical radio carrier hiss & hum (PRC-148 / walkie-talkie ambiance)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1750;
    bp.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(g, now + 0.04);
    gain.gain.setValueAtTime(g, now + Math.max(0.2, duration - 0.06));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Subtle 120Hz transceiver sub-hum
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(120, now);
    humGain.gain.setValueAtTime(0.001, now);
    humGain.gain.linearRampToValueAtTime(g * 0.5, now + 0.04);
    humGain.gain.setValueAtTime(g * 0.5, now + Math.max(0.2, duration - 0.06));
    humGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(bp).connect(gain).connect(out);
    hum.connect(humGain).connect(out);

    src.start(now);
    src.stop(now + duration + 0.02);
    hum.start(now);
    hum.stop(now + duration + 0.02);
  }

  private playRadioSquelch(isEnd = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // Walkie-talkie static burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isEnd ? 1700 : 2300;
    bp.Q.value = 2.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isEnd ? 0.42 : 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isEnd ? 0.075 : 0.085));
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 0.09);

    if (!isEnd) {
      // Authentic CS 1.6 / military two-tone PTT tactical mic chirp
      const osc1 = ctx.createOscillator();
      const osc1Gain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(1380, now);
      osc1Gain.gain.setValueAtTime(0.36, now);
      osc1Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      osc1.connect(osc1Gain).connect(out);
      osc1.start(now);
      osc1.stop(now + 0.028);

      const osc2 = ctx.createOscillator();
      const osc2Gain = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1860, now + 0.025);
      osc2Gain.gain.setValueAtTime(0.34, now + 0.025);
      osc2Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
      osc2.connect(osc2Gain).connect(out);
      osc2.start(now + 0.025);
      osc2.stop(now + 0.058);
    } else {
      // Trailing squelch chirp down ("krr-chk")
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(940, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.04);
      oscGain.gain.setValueAtTime(0.28, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(oscGain).connect(out);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  private playTacticalRadioVocalFormant(syllables: number, duration: number) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = 0.36;
    const step = duration / Math.max(1, syllables);

    // Procedural military radio vocal formant bursts so communications sound authentic
    // even if speech synthesis is delayed or muted by browser autoplay policy
    for (let i = 0; i < syllables; i++) {
      const t = now + 0.06 + i * step;
      const osc = ctx.createOscillator();
      const f1 = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      const basePitch = 125 + (i % 2 === 0 ? 18 : -12);
      osc.frequency.setValueAtTime(basePitch, t);
      osc.frequency.linearRampToValueAtTime(basePitch - 10, t + step * 0.65);

      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(950 + (i % 3) * 350, t);
      f1.Q.value = 3.0;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(g, t + 0.015);
      gain.gain.setValueAtTime(g, t + step * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, t + step * 0.75);

      osc.connect(f1).connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + step * 0.8);
    }
  }

  private pickRadioVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedVoice) return this.cachedVoice;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    this.cachedVoice =
      voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          /david|daniel|alex|mark|guy|ryan|oliver|george|google us english|english united states/i.test(
            v.name
          )
      ) ||
      voices.find((v) => v.lang.startsWith('en')) ||
      voices[0];
    return this.cachedVoice;
  }

  public speakRadio(
    phrase: string,
    opts?: { pitch?: number; rate?: number; priority?: boolean; fallbackSyllables?: number }
  ) {
    if (this.masterVolume <= 0.01) return;
    this.playRadioSquelch(false);

    const estimatedDuration = Math.max(0.65, Math.min(2.8, phrase.split(' ').length * 0.28));
    this.playRadioCarrier(estimatedDuration + 0.1);
    this.playTacticalRadioVocalFormant(
      opts?.fallbackSyllables ?? Math.max(2, phrase.split(' ').length),
      estimatedDuration
    );

    let ended = false;
    const finishComms = () => {
      if (ended) return;
      ended = true;
      this.playRadioSquelch(true);
    };

    setTimeout(finishComms, (estimatedDuration + 0.18) * 1000);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (opts?.priority) {
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'en-US';
      utter.pitch = opts?.pitch ?? 0.78;
      utter.rate = opts?.rate ?? 1.14;
      utter.volume = Math.max(0, Math.min(1, this.masterVolume * 1.18));
      const voice = this.pickRadioVoice();
      if (voice) utter.voice = voice;
      utter.onend = finishComms;
      utter.onerror = finishComms;
      synth.speak(utter);
    } catch {
      // Speech synthesis fallback is already handled by procedural vocal formants
    }
  }

  public playGunshot(weaponId: WeaponId, distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;

    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const dScale = Math.max(0, Math.min(1.15, distanceScale));
    if (dScale < 0.03) return;

    if (weaponId === 'knife') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.12);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.76 * dScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter).connect(gain).connect(out);
      src.start(now);
      src.stop(now + 0.15);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const noiseGain = ctx.createGain();

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();

    const boltOsc = ctx.createOscillator();
    const boltGain = ctx.createGain();
    boltOsc.type = 'triangle';
    boltOsc.frequency.setValueAtTime(2600, now + 0.012);
    boltOsc.frequency.exponentialRampToValueAtTime(800, now + 0.05);
    boltGain.gain.setValueAtTime(0.36 * dScale, now + 0.012);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    if (weaponId === 'ak47') {
      filter.frequency.setValueAtTime(1650, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.19);
      filter.Q.value = 0.75;
      noiseGain.gain.setValueAtTime(1.05 * dScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
      oscGain.gain.setValueAtTime(0.88 * dScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    } else if (weaponId === 'm4a1') {
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.1);
      filter.Q.value = 1.15;
      noiseGain.gain.setValueAtTime(0.78 * dScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(255, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.07);
      oscGain.gain.setValueAtTime(0.58 * dScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    } else if (weaponId === 'awp') {
      filter.frequency.setValueAtTime(1250, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + 0.45);
      filter.Q.value = 0.55;
      noiseGain.gain.setValueAtTime(1.25 * dScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
      oscGain.gain.setValueAtTime(1.05 * dScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    } else {
      filter.frequency.setValueAtTime(1850, now);
      filter.frequency.exponentialRampToValueAtTime(250, now + 0.22);
      noiseGain.gain.setValueAtTime(1.0 * dScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.type = 'square';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.14);
      oscGain.gain.setValueAtTime(0.76 * dScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    }

    src.connect(filter).connect(noiseGain).connect(out);
    osc.connect(oscGain).connect(out);
    boltOsc.connect(boltGain).connect(out);

    src.start(now);
    src.stop(now + 0.55);
    osc.start(now);
    osc.stop(now + 0.35);
    boltOsc.start(now + 0.012);
    boltOsc.stop(now + 0.065);
  }

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    if (headshot) {
      const dink1 = ctx.createOscillator();
      const dink2 = ctx.createOscillator();
      const gain = ctx.createGain();
      dink1.type = 'triangle';
      dink1.frequency.setValueAtTime(2000, now);
      dink1.frequency.exponentialRampToValueAtTime(3100, now + 0.06);
      dink2.type = 'sine';
      dink2.frequency.setValueAtTime(3600, now);
      dink2.frequency.exponentialRampToValueAtTime(2300, now + 0.09);
      gain.gain.setValueAtTime(0.78, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      dink1.connect(gain);
      dink2.connect(gain);
      gain.connect(out);
      dink1.start(now);
      dink2.start(now);
      dink1.stop(now + 0.16);
      dink2.stop(now + 0.16);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(950, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.055);
      gain.gain.setValueAtTime(0.58, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  public playKillConfirm() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.42, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.14);
      osc.connect(gain).connect(out);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.15);
    });
  }

  public playReload(durationSec = 1.7) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    const tMagOut = Math.max(0.08, Math.min(0.24, durationSec * 0.13));
    const tMagIn = Math.max(tMagOut + 0.35, durationSec * 0.5);
    const tBolt = Math.max(tMagIn + 0.28, durationSec * 0.77);

    // 1. Mag out latch click & rattle
    const src1 = ctx.createBufferSource();
    src1.buffer = this.noiseBuffer;
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 2400;
    f1.Q.value = 1.4;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.68, now + tMagOut);
    g1.gain.exponentialRampToValueAtTime(0.001, now + tMagOut + 0.12);
    src1.connect(f1).connect(g1).connect(out);
    src1.start(now + tMagOut);
    src1.stop(now + tMagOut + 0.14);

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1750, now + tMagOut);
    clickOsc.frequency.exponentialRampToValueAtTime(750, now + tMagOut + 0.055);
    clickGain.gain.setValueAtTime(0.38, now + tMagOut);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + tMagOut + 0.06);
    clickOsc.connect(clickGain).connect(out);
    clickOsc.start(now + tMagOut);
    clickOsc.stop(now + tMagOut + 0.065);

    // 2. Fresh magazine insertion metallic slap & lock click
    const src2 = ctx.createBufferSource();
    src2.buffer = this.noiseBuffer;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1550;
    f2.Q.value = 1.1;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.84, now + tMagIn);
    g2.gain.exponentialRampToValueAtTime(0.001, now + tMagIn + 0.13);
    src2.connect(f2).connect(g2).connect(out);
    src2.start(now + tMagIn);
    src2.stop(now + tMagIn + 0.16);

    const slapOsc = ctx.createOscillator();
    const slapGain = ctx.createGain();
    slapOsc.type = 'sine';
    slapOsc.frequency.setValueAtTime(240, now + tMagIn);
    slapOsc.frequency.exponentialRampToValueAtTime(92, now + tMagIn + 0.075);
    slapGain.gain.setValueAtTime(0.62, now + tMagIn);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + tMagIn + 0.085);
    slapOsc.connect(slapGain).connect(out);
    slapOsc.start(now + tMagIn);
    slapOsc.stop(now + tMagIn + 0.09);

    // 3. Heavy bolt charging handle rack & release
    const src3 = ctx.createBufferSource();
    src3.buffer = this.noiseBuffer;
    const f3 = ctx.createBiquadFilter();
    f3.type = 'highpass';
    f3.frequency.value = 1550;
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.88, now + tBolt);
    g3.gain.exponentialRampToValueAtTime(0.001, now + tBolt + 0.16);
    src3.connect(f3).connect(g3).connect(out);
    src3.start(now + tBolt);
    src3.stop(now + tBolt + 0.18);

    const boltOsc = ctx.createOscillator();
    const boltGain = ctx.createGain();
    boltOsc.type = 'triangle';
    boltOsc.frequency.setValueAtTime(1050, now + tBolt);
    boltOsc.frequency.exponentialRampToValueAtTime(340, now + tBolt + 0.12);
    boltGain.gain.setValueAtTime(0.55, now + tBolt);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + tBolt + 0.14);
    boltOsc.connect(boltGain).connect(out);
    boltOsc.start(now + tBolt);
    boltOsc.stop(now + tBolt + 0.15);
  }

  public playFootstep(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const dScale = Math.max(0, Math.min(1.15, distanceScale));
    if (dScale < 0.04) return;

    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // Layer 1: Low boot heel thump (audible weight)
    const srcLow = ctx.createBufferSource();
    srcLow.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const gainLow = ctx.createGain();
    gainLow.gain.setValueAtTime(0.58 * dScale, now);
    gainLow.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    srcLow.connect(lp).connect(gainLow).connect(out);
    srcLow.start(now);
    srcLow.stop(now + 0.13);

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(125 + Math.random() * 18, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.075);
    thumpGain.gain.setValueAtTime(0.45 * dScale, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thump.connect(thumpGain).connect(out);
    thump.start(now);
    thump.stop(now + 0.09);

    // Layer 2: Crisp concrete/sand gravel sole crunch (cuts through speakers & phone audio)
    const srcCrunch = ctx.createBufferSource();
    srcCrunch.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1280 + Math.random() * 380;
    bp.Q.value = 1.25;
    const gainCrunch = ctx.createGain();
    gainCrunch.gain.setValueAtTime(0.68 * dScale, now);
    gainCrunch.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    srcCrunch.connect(bp).connect(gainCrunch).connect(out);
    srcCrunch.start(now);
    srcCrunch.stop(now + 0.095);
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.035);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playBuyPurchase() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [700, 1200].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      gain.gain.setValueAtTime(0.45, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.11);
      osc.connect(gain).connect(out);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.12);
    });
  }

  public playFreezeStart() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.2);
    gain.gain.setValueAtTime(0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playRoundGo() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // Tactical CS alert tones: 3-tone military alert horn / whistle
    [440, 587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 1.4;
      bp.Q.value = 2.0;

      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.46, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.17);

      osc.connect(bp).connect(gain).connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.19);
    });

    const callouts = [
      'Go, go, go! Move out!',
      "Okay team, let's roll! Go, go, go!",
      'Lock and load! Move out!',
      'Go, go, go!',
    ];
    const phrase = callouts[Math.floor(Math.random() * callouts.length)];
    this.speakRadio(phrase, { pitch: 0.76, rate: 1.16, priority: true, fallbackSyllables: 4 });
  }

  public playRoundStart() {
    this.playRoundGo();
  }

  public playRoundWin(won: boolean, winnerTeam?: TeamId) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const notes = won ? [440, 554.37, 659.25, 880] : [349.23, 311.13, 233.08];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = won ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(won ? 0.46 : 0.36, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.34);
      osc.connect(gain).connect(out);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.36);
    });
    if (winnerTeam) {
      this.speakRadio(
        winnerTeam === 'CT' ? 'Counter-Terrorists win!' : 'Terrorists win!',
        { pitch: 0.76, rate: 1.05, priority: true, fallbackSyllables: 5 }
      );
    }
  }

  public playGrenadeThrow(grenadeId?: UtilityWeaponId, speakCallout = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.15);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 0.19);

    if (speakCallout && grenadeId) {
      const nowMs = performance.now();
      if (nowMs - this.lastGrenadeVoiceAt > 400) {
        this.lastGrenadeVoiceAt = nowMs;
        const phrase =
          grenadeId === 'hegrenade'
            ? 'Fire in the hole!'
            : grenadeId === 'flashbang'
              ? 'Flashbang out!'
              : grenadeId === 'smoke'
                ? 'Smoke grenade out!'
                : 'Incendiary out!';
        this.speakRadio(phrase, { pitch: 0.82, rate: 1.18, priority: true, fallbackSyllables: 4 });
      }
    }
  }

  public playGrenadeBounce(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const g = Math.max(0, Math.min(1.1, distanceScale));
    if (g < 0.03) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.05);
    gain.gain.setValueAtTime(0.48 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playHeExplosion(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const g = Math.max(0.22, Math.min(1.15, distanceScale));
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(820, now);
    filter.frequency.exponentialRampToValueAtTime(60, now + 0.82);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.22 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    src.connect(filter).connect(gain).connect(out);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.42);
    subGain.gain.setValueAtTime(1.0 * g, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(subGain).connect(out);

    src.start(now);
    src.stop(now + 0.9);
    sub.start(now);
    sub.stop(now + 0.46);
  }

  public playFlashbang(blindStrength = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.28);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 0.36);

    if (blindStrength > 0.2) {
      const ring = ctx.createOscillator();
      const ringGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(4400, now + 0.05);
      ring.frequency.exponentialRampToValueAtTime(3800, now + 1.8);
      ringGain.gain.setValueAtTime(0.35 * blindStrength, now + 0.05);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      ring.connect(ringGain).connect(out);
      ring.start(now + 0.05);
      ring.stop(now + 1.9);
    }
  }

  public playSmoke(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = Math.max(0.24, Math.min(1.15, distanceScale));

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3000, now);
    bp.frequency.exponentialRampToValueAtTime(1200, now + 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.72 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.35);
  }

  public playMolotov(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = Math.max(0.24, Math.min(1.15, distanceScale));

    [3400, 4600, 5800].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.015);
      gain.gain.setValueAtTime(0.32 * g, now + i * 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.015 + 0.08);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.015);
      osc.stop(now + i * 0.015 + 0.09);
    });

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(800, now);
    bp.frequency.exponentialRampToValueAtTime(360, now + 1.0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.84 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.1);
  }

  public playBombBeep(urgent = false) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const offsets = urgent ? [0, 0.05] : [0, 0.065];
    offsets.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(
        urgent ? (idx === 0 ? 2600 : 2900) : idx === 0 ? 2100 : 2300,
        now + offset
      );
      gain.gain.setValueAtTime(urgent ? 0.52 : 0.42, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(gain).connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  public playBombPlant() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [920, 1240, 1600].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.54, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.13);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.14);
    });
    this.speakRadio('The bomb has been planted!', {
      pitch: 0.75,
      rate: 1.06,
      priority: true,
      fallbackSyllables: 6,
    });
  }

  public playBombDefuseStart() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [1380, 1760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.36, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.065);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.075);
    });
  }

  public playBombDefuse() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [650, 980, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.56, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.24);
    });
    this.speakRadio('Bomb has been defused! Counter-Terrorists win!', {
      pitch: 0.78,
      rate: 1.06,
      priority: true,
      fallbackSyllables: 8,
    });
  }

  public playBombExplosion() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(550, now);
    filter.frequency.exponentialRampToValueAtTime(45, now + 1.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    src.connect(filter).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.35);
  }

  public setChristmasMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopChristmasMusic();
    } else {
      this.startChristmasMusic();
    }
  }

  public startChristmasMusic() {
    if (!this.musicEnabled || this.musicPlaying || typeof window === 'undefined') return;
    this.musicPlaying = true;

    // 1. Play real MP3 collab song
    try {
      if (!this.bgmAudio) {
        this.bgmAudio = new Audio('/assets/audio/bleachers_collab.mp3');
        this.bgmAudio.loop = true;
        this.bgmAudio.preload = 'auto';
      }
      this.bgmAudio.volume = Math.min(Math.max(this.masterVolume * 0.75, 0.05), 1.0);
      const playPromise = this.bgmAudio.play();
      if (playPromise !== undefined) {
        playPromise.catch((_err) => {
          // If browser policy blocks HTMLAudio until first user tap, fall back to Web Audio synthesis
          this.startSynthChristmasMusic();
        });
      }
    } catch (_e) {
      this.startSynthChristmasMusic();
    }
  }

  private startSynthChristmasMusic() {
    if (this.musicTimerId !== null) return;
    const playStep = () => {
      if (!this.musicPlaying || !this.musicEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state === 'suspended' || this.masterVolume <= 0.01) {
        this.musicTimerId = window.setTimeout(playStep, 420);
        return;
      }

      const out = this.getOutputNode(ctx);

      // Bleachers — "Merry Christmas Please Don't Call" Authentic Indie Pop Synth Arrangement
      const melody: [number, number, number][] = [
        // [noteHz, bassHz, durationScale]
        [523.25, 130.81, 1], // C5 + C3
        [659.25, 164.81, 1], // E5 + E3
        [783.99, 196.00, 2], // G5 + G3
        [880.00, 196.00, 1], // A5
        [783.99, 164.81, 1], // G5
        [659.25, 130.81, 2], // E5
        [587.33, 146.83, 1], // D5 + D3
        [523.25, 130.81, 1], // C5
        [440.00, 110.00, 2], // A4 + A2
        [523.25, 130.81, 1], // C5
        [587.33, 146.83, 1], // D5
        [659.25, 164.81, 2], // E5
        [783.99, 196.00, 2], // G5
        [1046.5, 261.63, 4], // C6 + C4 (Chorus peak)
        [987.77, 246.94, 1], // B5
        [880.00, 220.00, 1], // A5
        [783.99, 196.00, 2], // G5
        [659.25, 164.81, 2], // E5
        [587.33, 146.83, 2], // D5
        [523.25, 130.81, 4], // C5
      ];

      const stepData = melody[this.musicStep % melody.length];
      const noteHz = stepData[0];
      const bassHz = stepData[1];
      const durScale = stepData[2] || 1;
      this.musicStep = (this.musicStep + 1) % melody.length;
      const now = ctx.currentTime;
      const vol = 0.38;

      if (noteHz > 0) {
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        over.type = 'square';
        osc.frequency.setValueAtTime(noteHz, now);
        over.frequency.setValueAtTime(noteHz * 1.5, now);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(800, now + durScale * 0.22);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durScale * 0.34);

        osc.connect(filter).connect(gain);
        over.connect(filter);
        gain.connect(out);

        osc.start(now);
        over.start(now);
        osc.stop(now + durScale * 0.36);
        over.stop(now + durScale * 0.36);
      }

      if (bassHz > 0) {
        const bass = ctx.createOscillator();
        const bGain = ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(bassHz, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(vol * 0.85, now + 0.03);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + durScale * 0.38);
        bass.connect(bGain).connect(out);
        bass.start(now);
        bass.stop(now + durScale * 0.4);
      }

      this.musicTimerId = window.setTimeout(playStep, 240 * durScale);
    };

    playStep();
  }

  public stopChristmasMusic() {
    this.musicPlaying = false;
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch (_e) {
        // ignore
      }
    }
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.musicTimerId);
      this.musicTimerId = null;
    }
  }
}

export const soundEngine = new SoundEngine();
