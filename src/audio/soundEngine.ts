import type { TeamId, UtilityWeaponId, WeaponId } from '../types/game';

const BOMB_PLANTED_AUDIO_URL = '/assets/aistudio/bombpl_38fc6541.wav';
const BOMB_DEFUSED_AUDIO_URL = '/assets/aistudio/bombdef_b86e5bcf.wav';

const M4A1_SILENCED_SHOT_URL = '/assets/aistudio/m4a1-1_3ab705f8.wav';
const M4A1_UNSIL_SHOT_1_URL = '/assets/aistudio/m4a1_unsil-1_302d2b8a.wav';
const M4A1_UNSIL_SHOT_2_URL = '/assets/aistudio/m4a1_unsil-2_302d2b8a.wav';
const M4A1_CLIPOUT_URL = '/assets/aistudio/m4a1_clipout_92b70329.wav';
const M4A1_CLIPIN_URL = '/assets/aistudio/m4a1_clipin_1f5165c8.wav';
const M4A1_BOLTPULL_URL = '/assets/aistudio/m4a1_boltpull_2df3bf6e.wav';
const M4A1_SILENCER_ON_URL = '/assets/aistudio/m4a1_silencer_on_bc0c9eef.wav';

const AK47_SHOT_1_URL = '/assets/aistudio/ak47-1_9b4441e4.wav';
const AK47_SHOT_2_URL = '/assets/aistudio/ak47-2_9b4441e4.wav';
const AK47_CLIPOUT_URL = '/assets/aistudio/ak47_clipout_d38dfd63.wav';
const AK47_CLIPIN_URL = '/assets/aistudio/ak47_clipin_eaab9edd.wav';

const DEAGLE_SHOT_1_URL = '/assets/aistudio/deagle-1_a272b8b6.wav';
const DEAGLE_SHOT_2_URL = '/assets/aistudio/deagle-2_a272b8b6.wav';
const DEAGLE_DEPLOY_URL = '/assets/aistudio/de_deploy_f1644651.wav';
const DEAGLE_CLIPOUT_URL = '/assets/aistudio/de_clipout_1c0bef96.wav';
const CLIPIN1_URL = '/assets/aistudio/clipin1_019bb530.wav';
const CLIPOUT1_URL = '/assets/aistudio/clipout1_669c8cec.wav';

const USP_SILENCED_SHOT_1_URL = '/assets/aistudio/usp1_bfcc65e8.wav';
const USP_SILENCED_SHOT_2_URL = '/assets/aistudio/usp2_bfcc65e8.wav';
const USP_UNSIL_SHOT_URL = '/assets/aistudio/usp_unsil-1_26c4cc81.wav';
const USP_CLIPOUT_URL = '/assets/aistudio/usp_clipout_6fd18562.wav';
const USP_CLIPIN_URL = '/assets/aistudio/usp_clipin_37e8df12.wav';
const USP_SLIDEBACK_URL = '/assets/aistudio/usp_slideback_e55ec3b4.wav';
const USP_SLIDERELEASE_URL = '/assets/aistudio/usp_sliderelease_f020d13e.wav';
const USP_SILENCER_ON_URL = '/assets/aistudio/usp_silencer_on_20819ef4.wav';
const USP_SILENCER_OFF_URL = '/assets/aistudio/usp_silencer_off_3f3b9c8d.wav';

const PRELOAD_AUDIO_URLS = [
  BOMB_PLANTED_AUDIO_URL,
  BOMB_DEFUSED_AUDIO_URL,
  M4A1_SILENCED_SHOT_URL,
  M4A1_UNSIL_SHOT_1_URL,
  M4A1_UNSIL_SHOT_2_URL,
  M4A1_CLIPOUT_URL,
  M4A1_CLIPIN_URL,
  M4A1_BOLTPULL_URL,
  M4A1_SILENCER_ON_URL,
  AK47_SHOT_1_URL,
  AK47_SHOT_2_URL,
  AK47_CLIPOUT_URL,
  AK47_CLIPIN_URL,
  DEAGLE_SHOT_1_URL,
  DEAGLE_SHOT_2_URL,
  DEAGLE_DEPLOY_URL,
  DEAGLE_CLIPOUT_URL,
  CLIPIN1_URL,
  CLIPOUT1_URL,
  USP_SILENCED_SHOT_1_URL,
  USP_SILENCED_SHOT_2_URL,
  USP_UNSIL_SHOT_URL,
  USP_CLIPOUT_URL,
  USP_CLIPIN_URL,
  USP_SLIDEBACK_URL,
  USP_SLIDERELEASE_URL,
  USP_SILENCER_ON_URL,
  USP_SILENCER_OFF_URL,
];

interface ActiveBufferClip {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;
  private hardClipCurve: Float32Array<ArrayBuffer> | null = null;
  private audioClipCache = new Map<string, AudioBuffer>();
  private audioClipPromises = new Map<string, Promise<AudioBuffer | null>>();
  private clipsPreloaded = false;
  private bombDefuseVoiceUntil = 0;
  private delayedRoundWinTimer: number | null = null;
  private activeReloadClips: ActiveBufferClip[] = [];
  private activeDrawClips: ActiveBufferClip[] = [];
  private unsilShotAlternator = 0;
  private ak47ShotAlternator = 0;
  private deagleShotAlternator = 0;
  private uspsShotAlternator = 0;
  private masterVolume = 0.85;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private lastGrenadeVoiceAt = 0;
  private stepAlternator = 0;
  private lobbyMusicEnabled = true;
  private lobbyMusicWanted = false;
  private lobbyMusicPlaying = false;
  private lobbyMusicTimer: number | null = null;
  private lobbyMusicBus: GainNode | null = null;
  private lobbyMusicStep = 0;
  private lobbyNextNoteTime = 0;
  private lobbyUnlockBound: (() => void) | null = null;
  private lobbyAudioElement: HTMLAudioElement | null = null;
  private lobbyFadeTimer: number | null = null;
  // Calibrated gentle volume multiplier (0.22 of master volume) ensuring soothing background ambiance without overpowering
  private readonly lobbyTargetGain = 0.22;

  private computeBusGain(): number {
    if (this.masterVolume <= 0.01) return 0;
    return this.masterVolume * 1.8;
  }

  private buildDistortionCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) / (Math.PI + drive * Math.abs(x));
    }
    return curve;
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
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(5.5, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.0015, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      const masterBus = this.ctx.createGain();
      masterBus.gain.setValueAtTime(this.computeBusGain(), this.ctx.currentTime);
      masterBus.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.compressor = compressor;
      this.masterBus = masterBus;
    }

    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 2.2);
      const whiteBuf = this.ctx.createBuffer(1, length, sampleRate);
      const white = whiteBuf.getChannelData(0);

      const pinkBuf = this.ctx.createBuffer(1, length, sampleRate);
      const pink = pinkBuf.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;

      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        white[i] = w;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const p = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14;
        b6 = w * 0.115926;
        pink[i] = Math.max(-1, Math.min(1, p));
      }
      this.noiseBuffer = whiteBuf;
      this.pinkNoiseBuffer = pinkBuf;
    }

    if (!this.softClipCurve) {
      this.softClipCurve = this.buildDistortionCurve(14);
    }
    if (!this.hardClipCurve) {
      this.hardClipCurve = this.buildDistortionCurve(42);
    }
    if (!this.clipsPreloaded && this.ctx) {
      this.clipsPreloaded = true;
      for (const url of PRELOAD_AUDIO_URLS) {
        void this.loadAudioClip(url, this.ctx);
      }
    }
    return this.ctx;
  }

  private async loadAudioClip(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.audioClipCache.get(url);
    if (cached) return cached;

    const pending = this.audioClipPromises.get(url);
    if (pending) return pending;

    const task = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arrBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        this.audioClipCache.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.audioClipPromises.delete(url);
      }
    })();

    this.audioClipPromises.set(url, task);
    return task;
  }

  private playBufferClip(
    ctx: AudioContext,
    buf: AudioBuffer,
    delaySec: number,
    gainValue: number,
    opts?: {
      maxDurationSec?: number;
      playbackRate?: number;
      lowpassHz?: number;
      fadeOutSec?: number;
      trackAs?: 'reload' | 'draw';
    }
  ): ActiveBufferClip {
    const out = this.getOutputNode(ctx);
    const startAt = ctx.currentTime + Math.max(0, delaySec);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (opts?.playbackRate && opts.playbackRate !== 1) {
      src.playbackRate.setValueAtTime(opts.playbackRate, startAt);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainValue, startAt);

    let chain: AudioNode = src;
    if (opts?.lowpassHz && opts.lowpassHz > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lowpassHz, startAt);
      chain.connect(lp);
      chain = lp;
    }
    chain.connect(g).connect(out);

    const effectiveDur = opts?.maxDurationSec
      ? Math.min(buf.duration / (opts.playbackRate ?? 1), opts.maxDurationSec)
      : buf.duration / (opts?.playbackRate ?? 1);

    if (opts?.maxDurationSec && effectiveDur > 0.04) {
      const fadeSec = Math.min(opts.fadeOutSec ?? 0.03, effectiveDur * 0.35);
      const fadeStart = startAt + effectiveDur - fadeSec;
      g.gain.setValueAtTime(gainValue, fadeStart);
      g.gain.exponentialRampToValueAtTime(0.001, startAt + effectiveDur);
    }

    const clip: ActiveBufferClip = { src, gain: g };
    if (opts?.trackAs === 'reload') {
      this.activeReloadClips.push(clip);
    } else if (opts?.trackAs === 'draw') {
      this.activeDrawClips.push(clip);
    }

    src.onended = () => {
      if (opts?.trackAs === 'reload') {
        this.activeReloadClips = this.activeReloadClips.filter((c) => c !== clip);
      } else if (opts?.trackAs === 'draw') {
        this.activeDrawClips = this.activeDrawClips.filter((c) => c !== clip);
      }
    };

    src.start(startAt);
    if (opts?.maxDurationSec) {
      src.stop(startAt + effectiveDur + 0.01);
    }
    return clip;
  }

  private stopActiveClip(ctx: AudioContext, clip: ActiveBufferClip) {
    try {
      const now = ctx.currentTime;
      clip.gain.gain.cancelScheduledValues(now);
      clip.gain.gain.setValueAtTime(Math.max(0.001, clip.gain.gain.value), now);
      clip.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      clip.src.stop(now + 0.025);
    } catch {
      // Ignore already-stopped audio source
    }
  }

  public stopReloadAudio() {
    if (!this.ctx || this.activeReloadClips.length === 0) {
      this.activeReloadClips = [];
      return;
    }
    const clips = this.activeReloadClips;
    this.activeReloadClips = [];
    for (const clip of clips) {
      this.stopActiveClip(this.ctx, clip);
    }
  }

  private stopDrawAudio() {
    if (!this.ctx || this.activeDrawClips.length === 0) {
      this.activeDrawClips = [];
      return;
    }
    const clips = this.activeDrawClips;
    this.activeDrawClips = [];
    for (const clip of clips) {
      this.stopActiveClip(this.ctx, clip);
    }
  }

  private playBombAudioClip(url: string, delaySec: number, fallbackPhrase: string) {
    if (this.masterVolume <= 0.01 || typeof window === 'undefined') return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors
      }
    }

    const ctx = this.ensureContext();
    const gainValue = 1.05;
    if (ctx) {
      const cached = this.audioClipCache.get(url);
      if (cached) {
        this.playBufferClip(ctx, cached, delaySec, gainValue);
        return;
      }
      void this.loadAudioClip(url, ctx).then((decoded) => {
        if (decoded && this.masterVolume > 0.01) {
          this.playBufferClip(ctx, decoded, 0.02, gainValue);
          return;
        }
        try {
          const audio = new Audio(url);
          audio.volume = Math.max(0, Math.min(1, this.masterVolume));
          void audio.play().catch(() => {
            this.speakRadio(fallbackPhrase, {
              pitch: 0.76,
              rate: 1.06,
              priority: true,
              fallbackSyllables: 6,
            });
          });
        } catch {
          this.speakRadio(fallbackPhrase, {
            pitch: 0.76,
            rate: 1.06,
            priority: true,
            fallbackSyllables: 6,
          });
        }
      });
      return;
    }

    try {
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, this.masterVolume));
      void audio.play().catch(() => {});
    } catch {
      // Ignore audio element playback error
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterBus || ctx.destination;
  }

  public setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterBus) {
      this.masterBus.gain.setTargetAtTime(this.computeBusGain(), this.ctx.currentTime, 0.02);
    }
    if (this.lobbyAudioElement && this.lobbyMusicPlaying && this.lobbyFadeTimer === null) {
      this.lobbyAudioElement.volume = this.getLobbyTargetVolume();
    }
  }

  // ---------- Low-Level Foley & Ballistic Primitives ----------

  private playMetalTransient(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    freq: number,
    q: number,
    dur: number,
    vol: number,
    sweepTo?: number
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, time);
    if (sweepTo) {
      bp.frequency.exponentialRampToValueAtTime(Math.max(80, sweepTo), time + dur);
    }
    bp.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(bp).connect(gain).connect(out);
    src.start(time);
    src.stop(time + dur + 0.015);

    // Subtle crisp metallic ping core
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.88, time);
    osc.frequency.exponentialRampToValueAtTime((sweepTo ?? freq * 0.55) * 0.85, time + dur * 0.7);
    oscGain.gain.setValueAtTime(vol * 0.42, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.75);
    osc.connect(oscGain).connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private playMechSlide(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    startFreq: number,
    endFreq: number,
    q: number,
    dur: number,
    vol: number
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startFreq, time);
    bp.frequency.exponentialRampToValueAtTime(Math.max(100, endFreq), time + dur);
    bp.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.015, dur * 0.25));
    gain.gain.setValueAtTime(vol * 0.85, time + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(bp).connect(gain).connect(out);
    src.start(time, Math.random() * 0.6);
    src.stop(time + dur + 0.015);
  }

  private playReceiverThud(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    startFreq: number,
    endFreq: number,
    dur: number,
    vol: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), time + dur);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private playShellCasing(ctx: AudioContext, out: AudioNode, time: number, vol = 0.2, heavy = false) {
    const base = heavy ? 4200 : 5400;
    const bounceOffsets = [0, 0.068, 0.115];
    bounceOffsets.forEach((off, idx) => {
      const f = base + idx * 320 + (Math.random() - 0.5) * 350;
      const g = vol * (idx === 0 ? 1 : idx === 1 ? 0.58 : 0.28);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, time + off);
      osc.frequency.exponentialRampToValueAtTime(f * 0.86, time + off + 0.032);
      gain.gain.setValueAtTime(g, time + off);
      gain.gain.exponentialRampToValueAtTime(0.001, time + off + 0.038);
      osc.connect(gain).connect(out);
      osc.start(time + off);
      osc.stop(time + off + 0.042);
    });
  }

  // ---------- Radio Comms ----------

  private playRadioCarrier(duration = 1.2) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = 0.22;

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

    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(120, now);
    humGain.gain.setValueAtTime(0.001, now);
    humGain.gain.linearRampToValueAtTime(g * 0.45, now + 0.04);
    humGain.gain.setValueAtTime(g * 0.45, now + Math.max(0.2, duration - 0.06));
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

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isEnd ? 1700 : 2300;
    bp.Q.value = 2.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isEnd ? 0.36 : 0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isEnd ? 0.075 : 0.085));
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 0.09);

    if (!isEnd) {
      const osc1 = ctx.createOscillator();
      const osc1Gain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(1380, now);
      osc1Gain.gain.setValueAtTime(0.32, now);
      osc1Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      osc1.connect(osc1Gain).connect(out);
      osc1.start(now);
      osc1.stop(now + 0.028);

      const osc2 = ctx.createOscillator();
      const osc2Gain = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1860, now + 0.025);
      osc2Gain.gain.setValueAtTime(0.3, now + 0.025);
      osc2Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
      osc2.connect(osc2Gain).connect(out);
      osc2.start(now + 0.025);
      osc2.stop(now + 0.058);
    } else {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(940, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.04);
      oscGain.gain.setValueAtTime(0.24, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(oscGain).connect(out);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public playRadioChirp(isEnd = false) {
    this.playRadioSquelch(isEnd);
  }

  private playTacticalRadioVocalFormant(syllables: number, duration: number) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = 0.28;
    const step = duration / Math.max(1, syllables);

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
      utter.volume = Math.max(0, Math.min(1, this.masterVolume * 1.15));
      const voice = this.pickRadioVoice();
      if (voice) utter.voice = voice;
      utter.onend = finishComms;
      utter.onerror = finishComms;
      synth.speak(utter);
    } catch {
      // Speech synthesis fallback handled procedurally
    }
  }

  // ---------- Authentic Weapon Gunshots ----------

  public playGunshot(weaponId: WeaponId, distanceScale = 1, suppressedOverride?: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer || this.masterVolume <= 0.01) return;

    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const dScale = Math.max(0, Math.min(1.15, distanceScale));
    if (dScale < 0.03) return;

    // Slight natural pitch/timbre jitter per round so spray sounds organic
    const jitter = 0.96 + Math.random() * 0.08;

    if (weaponId === 'knife') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.11);
      bp.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.72 * dScale, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      src.connect(bp).connect(gain).connect(out);
      src.start(now);
      src.stop(now + 0.14);

      // Subtle steel whisper
      this.playMetalTransient(ctx, out, now + 0.008, 4600, 5.5, 0.05, 0.16 * dScale, 2600);
      return;
    }

    const noiseOffset = Math.random() * 0.45;

    if (weaponId === 'ak47') {
      const sampleUrl =
        this.ak47ShotAlternator++ % 2 === 0 ? AK47_SHOT_1_URL : AK47_SHOT_2_URL;
      const cachedShot = this.audioClipCache.get(sampleUrl);
      if (cachedShot) {
        this.playBufferClip(ctx, cachedShot, 0, 0.96 * dScale, {
          maxDurationSec: 2.55,
          fadeOutSec: 0.12,
          playbackRate: 0.985 + Math.random() * 0.03,
          lowpassHz: dScale < 0.72 ? 1400 + dScale * 6500 : undefined,
        });
        return;
      }
      void this.loadAudioClip(sampleUrl, ctx);

      // Fallback only if first shot fires before sample finishes decoding
      // CS 1.6 AK-47 (7.62x39mm): Ferocious dry bark + punchy chest thump + heavy steel carrier clack
      // 1. Saturated supersonic crack + muzzle blast
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = this.noiseBuffer;
      const crackBp = ctx.createBiquadFilter();
      crackBp.type = 'bandpass';
      crackBp.frequency.setValueAtTime(1750 * jitter, now);
      crackBp.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      crackBp.Q.value = 0.8;

      const shaper = ctx.createWaveShaper();
      shaper.curve = this.hardClipCurve;

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(1.12 * dScale, now);
      crackGain.gain.exponentialRampToValueAtTime(0.18 * dScale, now + 0.055);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      crackSrc.connect(crackBp).connect(shaper).connect(crackGain).connect(out);
      crackSrc.start(now, noiseOffset);
      crackSrc.stop(now + 0.19);

      // 2. Heavy 7.62mm low-mid chest thump & bark body
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sawtooth';
      bodyOsc.frequency.setValueAtTime(178 * jitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(46, now + 0.095);
      bodyGain.gain.setValueAtTime(0.95 * dScale, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

      const bodyLp = ctx.createBiquadFilter();
      bodyLp.type = 'lowpass';
      bodyLp.frequency.setValueAtTime(780, now);
      bodyLp.frequency.exponentialRampToValueAtTime(180, now + 0.1);
      bodyOsc.connect(bodyLp).connect(bodyGain).connect(out);
      bodyOsc.start(now);
      bodyOsc.stop(now + 0.12);

      // 3. Stamped-steel bolt carrier clack
      this.playMetalTransient(ctx, out, now + 0.014, 2400 * jitter, 3.2, 0.048, 0.42 * dScale, 920);

      // 4. Open-air acoustic tail
      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = this.pinkNoiseBuffer;
      const tailLp = ctx.createBiquadFilter();
      tailLp.type = 'lowpass';
      tailLp.frequency.setValueAtTime(1150 * Math.min(1, dScale + 0.25), now + 0.02);
      tailLp.frequency.exponentialRampToValueAtTime(170, now + 0.28);
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.55 * dScale, now + 0.02);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      tailSrc.connect(tailLp).connect(tailGain).connect(out);
      tailSrc.start(now, noiseOffset);
      tailSrc.stop(now + 0.32);

      if (dScale > 0.8) {
        this.playShellCasing(ctx, out, now + 0.26, 0.16 * dScale, false);
      }
      return;
    }

    if (weaponId === 'm4a1' || weaponId === 'm4a4') {
      const isSuppressed = weaponId === 'm4a1' ? (suppressedOverride ?? true) : false;
      const sampleUrl = isSuppressed
        ? M4A1_SILENCED_SHOT_URL
        : this.unsilShotAlternator++ % 2 === 0
          ? M4A1_UNSIL_SHOT_1_URL
          : M4A1_UNSIL_SHOT_2_URL;
      const cachedShot = this.audioClipCache.get(sampleUrl);
      if (cachedShot) {
        this.playBufferClip(ctx, cachedShot, 0, (isSuppressed ? 0.88 : 0.96) * dScale, {
          maxDurationSec: isSuppressed ? 1.15 : 2.35,
          playbackRate: 0.985 + Math.random() * 0.03,
          lowpassHz: dScale < 0.72 ? 1500 + dScale * 6500 : undefined,
        });
        return;
      }
      void this.loadAudioClip(sampleUrl, ctx);

      // Fallback only if first shot fires before sample finishes decoding
      const supSrc = ctx.createBufferSource();
      supSrc.buffer = this.pinkNoiseBuffer;
      const supBp = ctx.createBiquadFilter();
      supBp.type = 'bandpass';
      supBp.frequency.setValueAtTime((isSuppressed ? 2150 : 1950) * jitter, now);
      supBp.frequency.exponentialRampToValueAtTime(520, now + 0.068);
      supBp.Q.value = isSuppressed ? 1.45 : 0.95;
      const supGain = ctx.createGain();
      supGain.gain.setValueAtTime((isSuppressed ? 0.82 : 1.0) * dScale, now);
      supGain.gain.exponentialRampToValueAtTime(0.001, now + (isSuppressed ? 0.082 : 0.15));
      supSrc.connect(supBp).connect(supGain).connect(out);
      supSrc.start(now, noiseOffset);
      supSrc.stop(now + 0.16);

      this.playReceiverThud(ctx, out, now, 240 * jitter, 76, 0.065, 0.44 * dScale);
      this.playMetalTransient(ctx, out, now + 0.009, 3400 * jitter, 4.5, 0.038, 0.34 * dScale, 1550);
      return;
    }

    if (weaponId === 'awp') {
      // CS 1.6 AWP Magnum (.338 Lapua): Massive thunderous crack + sub shockwave + long canyon echo + signature bolt-action cycle!
      // 1. Saturated magnum muzzle crack
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = this.noiseBuffer;
      const crackBp = ctx.createBiquadFilter();
      crackBp.type = 'bandpass';
      crackBp.frequency.setValueAtTime(1450 * jitter, now);
      crackBp.frequency.exponentialRampToValueAtTime(160, now + 0.24);
      crackBp.Q.value = 0.65;

      const shaper = ctx.createWaveShaper();
      shaper.curve = this.hardClipCurve;

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(1.35 * dScale, now);
      crackGain.gain.exponentialRampToValueAtTime(0.28 * dScale, now + 0.1);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      crackSrc.connect(crackBp).connect(shaper).connect(crackGain).connect(out);
      crackSrc.start(now, noiseOffset);
      crackSrc.stop(now + 0.34);

      // 2. Massive sub-bass pressure wave
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(142 * jitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.28);
      const subLp = ctx.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.setValueAtTime(420, now);
      subLp.frequency.exponentialRampToValueAtTime(75, now + 0.28);
      subGain.gain.setValueAtTime(1.15 * dScale, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      subOsc.connect(subLp).connect(subGain).connect(out);
      subOsc.start(now);
      subOsc.stop(now + 0.36);

      // 3. Long echoing thunder tail across Dust2/map
      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = this.pinkNoiseBuffer;
      const tailLp = ctx.createBiquadFilter();
      tailLp.type = 'lowpass';
      tailLp.frequency.setValueAtTime(920, now + 0.04);
      tailLp.frequency.exponentialRampToValueAtTime(85, now + 0.72);
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.88 * dScale, now + 0.03);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      tailSrc.connect(tailLp).connect(tailGain).connect(out);
      tailSrc.start(now, noiseOffset);
      tailSrc.stop(now + 0.78);

      // 4. Signature AWP bolt-action cycle ("chk-clack... clik-chk") right after recoil settles
      if (dScale > 0.62) {
        const boltVol = Math.min(0.65, 0.52 * dScale);
        // Unlock & pull bolt back
        this.playMetalTransient(ctx, out, now + 0.42, 2600, 4.2, 0.045, boltVol * 0.78, 1200);
        this.playMechSlide(ctx, out, now + 0.45, 1900, 2900, 2.8, 0.09, boltVol * 0.65);
        // Ejected .338 brass shell casing clink
        this.playShellCasing(ctx, out, now + 0.59, boltVol * 0.4, true);
        // Push bolt forward & lock handle down
        this.playMechSlide(ctx, out, now + 0.7, 2500, 1400, 2.5, 0.085, boltVol * 0.62);
        this.playMetalTransient(ctx, out, now + 0.78, 3100, 4.8, 0.055, boltVol * 0.85, 1350);
        this.playReceiverThud(ctx, out, now + 0.78, 220, 82, 0.06, boltVol * 0.55);
      }
      return;
    }

    if (weaponId === 'zeus') {
      // Zeus x27: High-voltage plasma arc crack + electrical buzz
      const zSrc = ctx.createBufferSource();
      zSrc.buffer = this.noiseBuffer;
      const zBp = ctx.createBiquadFilter();
      zBp.type = 'bandpass';
      zBp.frequency.setValueAtTime(4200 * jitter, now);
      zBp.frequency.exponentialRampToValueAtTime(950, now + 0.14);
      zBp.Q.value = 2.4;
      const zGain = ctx.createGain();
      zGain.gain.setValueAtTime(1.05 * dScale, now);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      zSrc.connect(zBp).connect(zGain).connect(out);
      zSrc.start(now, noiseOffset);
      zSrc.stop(now + 0.18);

      const arcOsc = ctx.createOscillator();
      const arcGain = ctx.createGain();
      arcOsc.type = 'sawtooth';
      arcOsc.frequency.setValueAtTime(620 * jitter, now);
      arcOsc.frequency.exponentialRampToValueAtTime(125, now + 0.16);
      arcGain.gain.setValueAtTime(0.68 * dScale, now);
      arcGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      arcOsc.connect(arcGain).connect(out);
      arcOsc.start(now);
      arcOsc.stop(now + 0.19);
      return;
    }

    if (weaponId === 'usps' || weaponId === 'mp5sd') {
      const isSuppressed = weaponId === 'usps' ? (suppressedOverride ?? true) : true;

      if (weaponId === 'usps') {
        const sampleUrl = isSuppressed
          ? this.uspsShotAlternator++ % 2 === 0
            ? USP_SILENCED_SHOT_1_URL
            : USP_SILENCED_SHOT_2_URL
          : USP_UNSIL_SHOT_URL;
        const cachedShot = this.audioClipCache.get(sampleUrl);
        if (cachedShot) {
          this.playBufferClip(ctx, cachedShot, 0, (isSuppressed ? 0.94 : 0.98) * dScale, {
            lowpassHz: dScale < 0.72 ? 1500 + dScale * 6500 : undefined,
          });
          return;
        }
        void this.loadAudioClip(sampleUrl, ctx);
      }

      if (isSuppressed) {
        // Suppressed Pistol / SMG (USP-S / MP5-SD): Tight baffled air pop + mechanical bolt snap
        const pitchMul = weaponId === 'usps' ? 1.08 : 0.96;
        const supSrc = ctx.createBufferSource();
        supSrc.buffer = this.pinkNoiseBuffer;
        const supBp = ctx.createBiquadFilter();
        supBp.type = 'bandpass';
        supBp.frequency.setValueAtTime(2450 * pitchMul * jitter, now);
        supBp.frequency.exponentialRampToValueAtTime(560, now + 0.062);
        supBp.Q.value = 1.6;
        const supGain = ctx.createGain();
        supGain.gain.setValueAtTime(0.76 * dScale, now);
        supGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        supSrc.connect(supBp).connect(supGain).connect(out);
        supSrc.start(now, noiseOffset);
        supSrc.stop(now + 0.085);

        this.playReceiverThud(ctx, out, now, 265 * pitchMul * jitter, 88, 0.055, 0.42 * dScale);
        this.playMetalTransient(ctx, out, now + 0.008, 3600 * jitter, 4.8, 0.032, 0.32 * dScale, 1700);
        if (dScale > 0.85) {
          this.playShellCasing(ctx, out, now + 0.22, 0.1 * dScale, false);
        }
        return;
      }
      // Unsuppressed USP-S (.45 ACP) fallback if sample still decoding
    }

    if (
      weaponId === 'nova' ||
      weaponId === 'mag7' ||
      weaponId === 'sawedoff' ||
      weaponId === 'xm1014'
    ) {
      // 12-Gauge Shotguns: Massive low-end cannon boom + heavy chamber slap + pump rack
      const isPump = weaponId !== 'xm1014';
      const boomFreq = weaponId === 'sawedoff' ? 115 : weaponId === 'mag7' ? 132 : 124;

      const sgSrc = ctx.createBufferSource();
      sgSrc.buffer = this.noiseBuffer;
      const sgBp = ctx.createBiquadFilter();
      sgBp.type = 'bandpass';
      sgBp.frequency.setValueAtTime(1350 * jitter, now);
      sgBp.frequency.exponentialRampToValueAtTime(175, now + 0.24);
      sgBp.Q.value = 0.65;
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.hardClipCurve;
      const sgGain = ctx.createGain();
      sgGain.gain.setValueAtTime(1.28 * dScale, now);
      sgGain.gain.exponentialRampToValueAtTime(0.24 * dScale, now + 0.09);
      sgGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      sgSrc.connect(sgBp).connect(shaper).connect(sgGain).connect(out);
      sgSrc.start(now, noiseOffset);
      sgSrc.stop(now + 0.32);

      this.playReceiverThud(ctx, out, now, boomFreq * jitter, 32, 0.22, 1.05 * dScale);
      this.playMetalTransient(ctx, out, now + 0.014, 2100 * jitter, 3.2, 0.055, 0.45 * dScale, 880);

      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = this.pinkNoiseBuffer;
      const tailLp = ctx.createBiquadFilter();
      tailLp.type = 'lowpass';
      tailLp.frequency.setValueAtTime(880, now + 0.02);
      tailLp.frequency.exponentialRampToValueAtTime(110, now + 0.45);
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.74 * dScale, now + 0.02);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      tailSrc.connect(tailLp).connect(tailGain).connect(out);
      tailSrc.start(now, noiseOffset);
      tailSrc.stop(now + 0.5);

      if (isPump && dScale > 0.55) {
        // Signature shotgun pump rack ("chk-chk!")
        this.playMechSlide(ctx, out, now + 0.28, 1700, 2600, 2.8, 0.075, 0.48 * dScale);
        this.playMetalTransient(ctx, out, now + 0.36, 2600, 4.5, 0.045, 0.52 * dScale, 1200);
        this.playMechSlide(ctx, out, now + 0.42, 2300, 1450, 2.5, 0.07, 0.44 * dScale);
      }
      return;
    }

    if (weaponId === 'ssg08' || weaponId === 'scar20' || weaponId === 'g3sg1') {
      // Scout (.308) & Auto-Snipers (7.62mm DMR)
      const isScout = weaponId === 'ssg08';
      const snSrc = ctx.createBufferSource();
      snSrc.buffer = this.noiseBuffer;
      const snBp = ctx.createBiquadFilter();
      snBp.type = 'bandpass';
      snBp.frequency.setValueAtTime((isScout ? 1850 : 1550) * jitter, now);
      snBp.frequency.exponentialRampToValueAtTime(220, now + 0.2);
      snBp.Q.value = 0.72;
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.hardClipCurve;
      const snGain = ctx.createGain();
      snGain.gain.setValueAtTime((isScout ? 1.18 : 1.22) * dScale, now);
      snGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      snSrc.connect(snBp).connect(shaper).connect(snGain).connect(out);
      snSrc.start(now, noiseOffset);
      snSrc.stop(now + 0.28);

      this.playReceiverThud(ctx, out, now, (isScout ? 168 : 145) * jitter, 38, 0.16, 0.92 * dScale);
      this.playMetalTransient(ctx, out, now + 0.012, 2750 * jitter, 4.0, 0.048, 0.46 * dScale, 1180);

      if (isScout && dScale > 0.62) {
        const boltVol = Math.min(0.58, 0.45 * dScale);
        this.playMechSlide(ctx, out, now + 0.34, 2100, 3100, 3.0, 0.075, boltVol * 0.65);
        this.playShellCasing(ctx, out, now + 0.46, boltVol * 0.35, true);
        this.playMetalTransient(ctx, out, now + 0.56, 3200, 4.8, 0.048, boltVol * 0.78, 1400);
      }
      return;
    }

    if (
      weaponId === 'ump45' ||
      weaponId === 'mp9' ||
      weaponId === 'mac10' ||
      weaponId === 'ppbizon' ||
      weaponId === 'mp7' ||
      weaponId === 'p90'
    ) {
      // Tactical SMGs
      const isHeavy45 = weaponId === 'ump45';
      const baseFreq = isHeavy45 ? 1550 : weaponId === 'p90' ? 2350 : 2050;
      const smgSrc = ctx.createBufferSource();
      smgSrc.buffer = this.noiseBuffer;
      const smgBp = ctx.createBiquadFilter();
      smgBp.type = 'bandpass';
      smgBp.frequency.setValueAtTime(baseFreq * jitter, now);
      smgBp.frequency.exponentialRampToValueAtTime(isHeavy45 ? 360 : 520, now + 0.09);
      smgBp.Q.value = 1.05;
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.softClipCurve;
      const smgGain = ctx.createGain();
      smgGain.gain.setValueAtTime((isHeavy45 ? 0.96 : 0.86) * dScale, now);
      smgGain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
      smgSrc.connect(smgBp).connect(shaper).connect(smgGain).connect(out);
      smgSrc.start(now, noiseOffset);
      smgSrc.stop(now + 0.14);

      this.playReceiverThud(ctx, out, now, (isHeavy45 ? 195 : 255) * jitter, 68, 0.068, 0.55 * dScale);
      this.playMetalTransient(ctx, out, now + 0.008, 3200 * jitter, 4.2, 0.035, 0.38 * dScale, 1450);
      if (dScale > 0.82) {
        this.playShellCasing(ctx, out, now + 0.2, 0.12 * dScale, false);
      }
      return;
    }

    if (
      weaponId === 'negev' ||
      weaponId === 'm249' ||
      weaponId === 'famas' ||
      weaponId === 'galil' ||
      weaponId === 'aug' ||
      weaponId === 'sg553'
    ) {
      // Unsuppressed Assault Rifles & Belt-Fed LMGs
      const isLmg = weaponId === 'negev' || weaponId === 'm249';
      const rifleFreq = isLmg ? 1620 : weaponId === 'famas' ? 2150 : 1850;
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = this.noiseBuffer;
      const rBp = ctx.createBiquadFilter();
      rBp.type = 'bandpass';
      rBp.frequency.setValueAtTime(rifleFreq * jitter, now);
      rBp.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      rBp.Q.value = 0.85;
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.hardClipCurve;
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime((isLmg ? 1.12 : 1.04) * dScale, now);
      rGain.gain.exponentialRampToValueAtTime(0.18 * dScale, now + 0.055);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      rSrc.connect(rBp).connect(shaper).connect(rGain).connect(out);
      rSrc.start(now, noiseOffset);
      rSrc.stop(now + 0.19);

      this.playReceiverThud(ctx, out, now, (isLmg ? 165 : 210) * jitter, 52, 0.09, 0.78 * dScale);
      this.playMetalTransient(ctx, out, now + 0.012, (isLmg ? 2800 : 3000) * jitter, 3.8, 0.044, 0.44 * dScale, 1250);
      if (isLmg) {
        // Brass disintegrating link clink
        this.playMetalTransient(ctx, out, now + 0.025, 4400 * jitter, 6.2, 0.028, 0.22 * dScale, 2800);
      }
      if (dScale > 0.82) {
        this.playShellCasing(ctx, out, now + 0.25, 0.15 * dScale, false);
      }
      return;
    }

    if (weaponId === 'deagle') {
      const sampleUrl =
        this.deagleShotAlternator++ % 2 === 0 ? DEAGLE_SHOT_1_URL : DEAGLE_SHOT_2_URL;
      const cachedShot = this.audioClipCache.get(sampleUrl);
      if (cachedShot) {
        this.playBufferClip(ctx, cachedShot, 0, 1.05 * dScale, {
          maxDurationSec: 2.68,
          fadeOutSec: 0.12,
          playbackRate: 0.99 + Math.random() * 0.02,
          lowpassHz: dScale < 0.72 ? 1500 + dScale * 6500 : undefined,
        });
        if (dScale > 0.78) {
          this.playShellCasing(ctx, out, now + 0.24, 0.18 * dScale, true);
        }
        return;
      }
      void this.loadAudioClip(sampleUrl, ctx);
    }

    // Pistols: Desert Eagle .50, R8 Revolver, Glock-18, P250, Dual Berettas, Five-SeveN, Tec-9, CZ75-Auto
    const isHeavyHandgun = weaponId === 'deagle' || weaponId === 'r8';
    const deSrc = ctx.createBufferSource();
    deSrc.buffer = this.noiseBuffer;
    const deBp = ctx.createBiquadFilter();
    deBp.type = 'bandpass';
    deBp.frequency.setValueAtTime((isHeavyHandgun ? 2050 : 2450) * jitter, now);
    deBp.frequency.exponentialRampToValueAtTime(isHeavyHandgun ? 290 : 420, now + (isHeavyHandgun ? 0.16 : 0.1));
    deBp.Q.value = isHeavyHandgun ? 0.85 : 1.15;

    const deShaper = ctx.createWaveShaper();
    deShaper.curve = this.softClipCurve;

    const deGain = ctx.createGain();
    deGain.gain.setValueAtTime((isHeavyHandgun ? 1.15 : 0.92) * dScale, now);
    deGain.gain.exponentialRampToValueAtTime(0.16 * dScale, now + 0.055);
    deGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavyHandgun ? 0.21 : 0.135));
    deSrc.connect(deBp).connect(deShaper).connect(deGain).connect(out);
    deSrc.start(now, noiseOffset);
    deSrc.stop(now + (isHeavyHandgun ? 0.23 : 0.15));

    const deOsc = ctx.createOscillator();
    const deOscGain = ctx.createGain();
    deOsc.type = 'square';
    deOsc.frequency.setValueAtTime((isHeavyHandgun ? 235 : 285) * jitter, now);
    deOsc.frequency.exponentialRampToValueAtTime(isHeavyHandgun ? 52 : 76, now + (isHeavyHandgun ? 0.11 : 0.075));
    const deLp = ctx.createBiquadFilter();
    deLp.type = 'lowpass';
    deLp.frequency.setValueAtTime(isHeavyHandgun ? 980 : 1180, now);
    deLp.frequency.exponentialRampToValueAtTime(210, now + 0.1);
    deOscGain.gain.setValueAtTime((isHeavyHandgun ? 0.76 : 0.56) * dScale, now);
    deOscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    deOsc.connect(deLp).connect(deOscGain).connect(out);
    deOsc.start(now);
    deOsc.stop(now + 0.13);

    // Pistol steel slide snap
    this.playMetalTransient(ctx, out, now + 0.015, (isHeavyHandgun ? 2900 : 3400) * jitter, 4.0, 0.04, 0.44 * dScale, 1280);

    if (isHeavyHandgun) {
      const deTail = ctx.createBufferSource();
      deTail.buffer = this.pinkNoiseBuffer;
      const deTailLp = ctx.createBiquadFilter();
      deTailLp.type = 'lowpass';
      deTailLp.frequency.setValueAtTime(1050, now + 0.02);
      deTailLp.frequency.exponentialRampToValueAtTime(150, now + 0.26);
      const deTailGain = ctx.createGain();
      deTailGain.gain.setValueAtTime(0.5 * dScale, now + 0.02);
      deTailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      deTail.connect(deTailLp).connect(deTailGain).connect(out);
      deTail.start(now, noiseOffset);
      deTail.stop(now + 0.3);
    }

    if (dScale > 0.78 && weaponId !== 'r8') {
      this.playShellCasing(ctx, out, now + 0.24, (isHeavyHandgun ? 0.17 : 0.12) * dScale, isHeavyHandgun);
    }
  }

  // ---------- Weapon-Specific Authentic Mechanical Reloads ----------

  public playReload(durationSec = 1.7, weaponId?: WeaponId) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    this.stopReloadAudio();
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const dur = Math.max(0.9, durationSec);

    if (weaponId === 'ak47') {
      const clipOutBuf = this.audioClipCache.get(AK47_CLIPOUT_URL);
      const clipInBuf = this.audioClipCache.get(AK47_CLIPIN_URL);
      if (clipOutBuf && clipInBuf) {
        const dOut = dur * 0.08;
        const dIn = dur * 0.41;
        const dBoltPull = dur * 0.72;
        const dBoltSlam = dur * 0.83;

        this.playBufferClip(ctx, clipOutBuf, dOut, 0.92, {
          maxDurationSec: Math.max(0.5, dIn - dOut + 0.02),
          fadeOutSec: 0.04,
          trackAs: 'reload',
        });
        this.playBufferClip(ctx, clipInBuf, dIn, 0.96, {
          maxDurationSec: Math.max(0.55, dBoltPull - dIn + 0.04),
          fadeOutSec: 0.04,
          trackAs: 'reload',
        });

        // Stamped steel bolt carrier pull & slam after magazine lock
        const tBoltPull = now + dBoltPull;
        const tBoltSlam = now + dBoltSlam;
        this.playMechSlide(ctx, out, tBoltPull, 1650, 2850, 2.8, 0.11, 0.64);
        this.playMetalTransient(ctx, out, tBoltPull, 2200, 3.5, 0.045, 0.44, 1350);
        this.playMetalTransient(ctx, out, tBoltSlam, 3300, 5.0, 0.065, 0.78, 1250);
        this.playReceiverThud(ctx, out, tBoltSlam, 265, 96, 0.07, 0.56);
        return;
      }

      void this.loadAudioClip(AK47_CLIPOUT_URL, ctx);
      void this.loadAudioClip(AK47_CLIPIN_URL, ctx);

      // AK-47: 1) Paddle release click, 2) Rock-out curved steel mag, 3) Rock-in & lock clack, 4) Heavy bolt pull & spring slam
      const tLatch = now + dur * 0.08;
      const tOut = now + dur * 0.15;
      const tIn = now + dur * 0.49;
      const tBoltPull = now + dur * 0.73;
      const tBoltSlam = now + dur * 0.84;

      this.playMetalTransient(ctx, out, tLatch, 3100, 5.2, 0.042, 0.48, 1450);
      this.playMechSlide(ctx, out, tOut, 1350, 2250, 2.2, 0.13, 0.56);
      this.playMetalTransient(ctx, out, tOut + 0.08, 1950, 3.6, 0.04, 0.34, 980);

      // Fresh steel magazine rock-in & solid lock
      this.playMechSlide(ctx, out, tIn - 0.06, 950, 1750, 1.9, 0.08, 0.45);
      this.playReceiverThud(ctx, out, tIn, 210, 78, 0.085, 0.72);
      this.playMetalTransient(ctx, out, tIn + 0.018, 2550, 4.8, 0.055, 0.65, 1100);

      // Stamped steel bolt carrier pull & slam
      this.playMechSlide(ctx, out, tBoltPull, 1650, 2850, 2.8, 0.11, 0.64);
      this.playMetalTransient(ctx, out, tBoltPull, 2200, 3.5, 0.045, 0.44, 1350);
      this.playMetalTransient(ctx, out, tBoltSlam, 3300, 5.0, 0.065, 0.78, 1250);
      this.playReceiverThud(ctx, out, tBoltSlam, 265, 96, 0.07, 0.56);
      return;
    }

    if (weaponId === 'm4a1' || weaponId === 'm4a4') {
      const clipOutBuf = this.audioClipCache.get(M4A1_CLIPOUT_URL);
      const clipInBuf = this.audioClipCache.get(M4A1_CLIPIN_URL);
      const boltPullBuf = this.audioClipCache.get(M4A1_BOLTPULL_URL);
      if (clipOutBuf && clipInBuf && boltPullBuf) {
        const dOut = dur * 0.1;
        const dIn = dur * 0.4;
        const dBolt = dur * 0.71;

        this.playBufferClip(ctx, clipOutBuf, dOut, 0.88, {
          maxDurationSec: Math.max(0.36, dIn - dOut - 0.015),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });
        this.playBufferClip(ctx, clipInBuf, dIn, 0.92, {
          maxDurationSec: Math.max(0.45, dBolt - dIn + 0.02),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });
        this.playBufferClip(ctx, boltPullBuf, dBolt, 0.92, {
          maxDurationSec: 0.65,
          fadeOutSec: 0.04,
          trackAs: 'reload',
        });
        return;
      }

      void this.loadAudioClip(M4A1_CLIPOUT_URL, ctx);
      void this.loadAudioClip(M4A1_CLIPIN_URL, ctx);
      void this.loadAudioClip(M4A1_BOLTPULL_URL, ctx);

      // Procedural fallback if reload starts before clips finish decoding
      const tBtn = now + dur * 0.07;
      const tDrop = now + dur * 0.13;
      const tIn = now + dur * 0.5;
      const tBolt = now + dur * 0.76;

      this.playMetalTransient(ctx, out, tBtn, 3600, 6.0, 0.032, 0.46, 1900);
      this.playMechSlide(ctx, out, tDrop, 2300, 1150, 2.4, 0.11, 0.48);
      this.playMechSlide(ctx, out, tIn - 0.05, 1450, 2350, 2.2, 0.075, 0.46);
      this.playReceiverThud(ctx, out, tIn, 235, 92, 0.07, 0.68);
      this.playMetalTransient(ctx, out, tIn + 0.016, 3150, 5.2, 0.048, 0.62, 1600);
      this.playMetalTransient(ctx, out, tBolt, 2950, 4.8, 0.058, 0.74, 1320);
      return;
    }

    if (weaponId === 'awp') {
      // AWP: 1) Heavy bolt unlock & open, 2) Box mag release & pull out, 3) Heavy mag insert & latch, 4) Bolt push forward & lock down
      const tBoltOpen = now + dur * 0.07;
      const tMagOut = now + dur * 0.25;
      const tMagIn = now + dur * 0.56;
      const tBoltClose = now + dur * 0.76;
      const tBoltLock = now + dur * 0.85;

      this.playMetalTransient(ctx, out, tBoltOpen, 2500, 4.2, 0.05, 0.6, 1180);
      this.playMechSlide(ctx, out, tBoltOpen + 0.03, 1450, 2350, 2.5, 0.11, 0.55);

      this.playMetalTransient(ctx, out, tMagOut, 2800, 4.8, 0.04, 0.44, 1350);
      this.playMechSlide(ctx, out, tMagOut + 0.03, 1200, 720, 2.0, 0.14, 0.56);

      // Heavy .338 box mag lock
      this.playMechSlide(ctx, out, tMagIn - 0.07, 880, 1550, 2.1, 0.09, 0.5);
      this.playReceiverThud(ctx, out, tMagIn, 165, 62, 0.1, 0.82);
      this.playMetalTransient(ctx, out, tMagIn + 0.02, 2650, 5.0, 0.06, 0.68, 1150);

      // Heavy bolt push & lock down
      this.playMechSlide(ctx, out, tBoltClose, 2200, 1350, 2.4, 0.11, 0.58);
      this.playMetalTransient(ctx, out, tBoltLock, 3050, 5.2, 0.065, 0.78, 1280);
      this.playReceiverThud(ctx, out, tBoltLock, 240, 82, 0.08, 0.62);
      return;
    }

    if (weaponId === 'deagle') {
      const clipOutBuf = this.audioClipCache.get(DEAGLE_CLIPOUT_URL);
      const clipInBuf = this.audioClipCache.get(CLIPIN1_URL);
      const clipOut1Buf = this.audioClipCache.get(CLIPOUT1_URL);

      const dOut = dur * 0.08;
      const dDropHit = Math.min(dur * 0.4, 0.42);
      const dIn = dur * 0.48;
      const dRack = dur * 0.74;
      const dSnap = dur * 0.84;

      if (clipOutBuf && clipInBuf) {
        // 1. Authentic CS Deagle clipout sound
        this.playBufferClip(ctx, clipOutBuf, dOut, 0.95, {
          maxDurationSec: Math.max(0.38, dIn - dOut - 0.02),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });

        // 2. Spent steel magazine clatter hitting ground
        this.playMetalTransient(ctx, out, now + dDropHit, 2600, 5.4, 0.028, 0.18, 1250);
        this.playMetalTransient(ctx, out, now + dDropHit + 0.045, 2900, 5.8, 0.022, 0.1, 1400);

        // 3. Authentic CS clipin slap sound
        this.playBufferClip(ctx, clipInBuf, dIn, 0.98, {
          maxDurationSec: Math.max(0.55, dRack - dIn + 0.03),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });

        // 4. Heavy pistol slide rack & snap forward
        if (clipOut1Buf) {
          this.playBufferClip(ctx, clipOut1Buf, dRack, 0.88, {
            maxDurationSec: 0.55,
            fadeOutSec: 0.04,
            trackAs: 'reload',
          });
        } else {
          this.playMechSlide(ctx, out, now + dRack, 2100, 3150, 3.0, 0.08, 0.6);
          this.playMetalTransient(ctx, out, now + dSnap, 3450, 5.5, 0.055, 0.76, 1500);
          this.playReceiverThud(ctx, out, now + dSnap, 310, 125, 0.05, 0.46);
        }
        return;
      }

      void this.loadAudioClip(DEAGLE_CLIPOUT_URL, ctx);
      void this.loadAudioClip(CLIPIN1_URL, ctx);
      void this.loadAudioClip(CLIPOUT1_URL, ctx);

      // Procedural fallback if reload begins before audio finishes decoding
      this.playMetalTransient(ctx, out, now + dOut, 3750, 6.2, 0.032, 0.48, 1850);
      this.playMechSlide(ctx, out, now + dOut + 0.025, 2400, 1450, 2.8, 0.095, 0.48);
      this.playMetalTransient(ctx, out, now + dDropHit, 2600, 5.4, 0.028, 0.18, 1250);
      this.playMetalTransient(ctx, out, now + dDropHit + 0.045, 2900, 5.8, 0.022, 0.1, 1400);
      this.playMechSlide(ctx, out, now + dIn - 0.04, 1500, 2500, 2.4, 0.06, 0.46);
      this.playReceiverThud(ctx, out, now + dIn, 270, 110, 0.065, 0.7);
      this.playMetalTransient(ctx, out, now + dIn + 0.012, 3150, 5.2, 0.045, 0.64, 1420);
      this.playMechSlide(ctx, out, now + dRack, 2100, 3150, 3.0, 0.08, 0.6);
      this.playMetalTransient(ctx, out, now + dSnap, 3450, 5.5, 0.055, 0.76, 1500);
      this.playReceiverThud(ctx, out, now + dSnap, 310, 125, 0.05, 0.46);
      return;
    }

    if (weaponId === 'usps') {
      const clipOutBuf = this.audioClipCache.get(USP_CLIPOUT_URL);
      const clipInBuf = this.audioClipCache.get(USP_CLIPIN_URL);
      const slideBackBuf = this.audioClipCache.get(USP_SLIDEBACK_URL);
      const slideReleaseBuf = this.audioClipCache.get(USP_SLIDERELEASE_URL);

      const dOut = dur * 0.06;
      const dIn = dur * 0.44;
      const dSlideBack = dur * 0.70;
      const dSlideRelease = dur * 0.85;

      if (clipOutBuf && clipInBuf) {
        this.playBufferClip(ctx, clipOutBuf, dOut, 0.94, {
          maxDurationSec: Math.max(0.45, dIn - dOut + 0.02),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });
        this.playBufferClip(ctx, clipInBuf, dIn, 0.96, {
          maxDurationSec: Math.max(0.42, dSlideBack - dIn + 0.04),
          fadeOutSec: 0.035,
          trackAs: 'reload',
        });

        if (slideBackBuf) {
          this.playBufferClip(ctx, slideBackBuf, dSlideBack, 0.9, {
            maxDurationSec: Math.max(0.2, dSlideRelease - dSlideBack + 0.03),
            fadeOutSec: 0.03,
            trackAs: 'reload',
          });
        } else {
          this.playMechSlide(ctx, out, now + dSlideBack, 2100, 3150, 2.8, 0.08, 0.55);
        }

        if (slideReleaseBuf) {
          this.playBufferClip(ctx, slideReleaseBuf, dSlideRelease, 0.94, {
            trackAs: 'reload',
          });
        } else {
          this.playMetalTransient(ctx, out, now + dSlideRelease, 3450, 5.4, 0.05, 0.68, 1500);
        }
        return;
      }

      void this.loadAudioClip(USP_CLIPOUT_URL, ctx);
      void this.loadAudioClip(USP_CLIPIN_URL, ctx);
      void this.loadAudioClip(USP_SLIDEBACK_URL, ctx);
      void this.loadAudioClip(USP_SLIDERELEASE_URL, ctx);
    }

    if (weaponId === 'nova' || weaponId === 'sawedoff' || weaponId === 'xm1014') {
      // Tube-fed Shotguns: Shell-by-shell thumb loading clicks + pump rack
      const shellCount = 4;
      for (let i = 0; i < shellCount; i++) {
        const tShell = now + dur * (0.14 + i * 0.14);
        this.playMetalTransient(ctx, out, tShell, 2850, 5.2, 0.036, 0.56, 1300);
        this.playReceiverThud(ctx, out, tShell + 0.01, 240, 96, 0.045, 0.52);
      }
      const tPump = now + dur * 0.78;
      this.playMechSlide(ctx, out, tPump, 1750, 2700, 2.8, 0.085, 0.62);
      this.playMetalTransient(ctx, out, tPump + 0.09, 2950, 5.0, 0.05, 0.68, 1350);
      return;
    }

    if (weaponId === 'r8') {
      // Revolver: Cylinder release click, swing out, speedloader insert, cylinder slam shut
      this.playMetalTransient(ctx, out, now + dur * 0.1, 3500, 6.0, 0.035, 0.5, 1650);
      this.playMechSlide(ctx, out, now + dur * 0.16, 2100, 1400, 2.4, 0.09, 0.45);
      this.playReceiverThud(ctx, out, now + dur * 0.5, 250, 92, 0.07, 0.68);
      this.playMetalTransient(ctx, out, now + dur * 0.52, 3100, 5.5, 0.045, 0.6, 1400);
      this.playMetalTransient(ctx, out, now + dur * 0.8, 3700, 6.2, 0.05, 0.72, 1600);
      return;
    }

    if (weaponId === 'negev' || weaponId === 'm249') {
      // LMGs: Feed cover unlatch, heavy box mag drop, fresh 100/150-rd box lock, belt set, cover slam & charging rack
      this.playMetalTransient(ctx, out, now + dur * 0.08, 2500, 4.4, 0.05, 0.6, 1100);
      this.playReceiverThud(ctx, out, now + dur * 0.2, 160, 58, 0.12, 0.72);
      this.playReceiverThud(ctx, out, now + dur * 0.52, 145, 52, 0.13, 0.88);
      this.playMetalTransient(ctx, out, now + dur * 0.54, 2800, 5.0, 0.06, 0.7, 1250);
      this.playMetalTransient(ctx, out, now + dur * 0.74, 3300, 5.4, 0.06, 0.78, 1350);
      this.playMechSlide(ctx, out, now + dur * 0.84, 1550, 2850, 2.8, 0.11, 0.68);
      return;
    }

    if (weaponId === 'ssg08') {
      // Bolt sniper reload like AWP
      this.playMetalTransient(ctx, out, now + dur * 0.08, 2600, 4.4, 0.045, 0.56, 1250);
      this.playMechSlide(ctx, out, now + dur * 0.25, 1300, 820, 2.1, 0.12, 0.52);
      this.playReceiverThud(ctx, out, now + dur * 0.56, 185, 72, 0.09, 0.76);
      this.playMetalTransient(ctx, out, now + dur * 0.58, 2750, 5.0, 0.055, 0.64, 1200);
      this.playMechSlide(ctx, out, now + dur * 0.76, 2250, 1450, 2.5, 0.1, 0.56);
      this.playMetalTransient(ctx, out, now + dur * 0.85, 3150, 5.2, 0.06, 0.74, 1350);
      return;
    }

    // Tactical reload sequence for Pistols, SMGs, and Rifles
    const tMagOut = now + Math.max(0.08, Math.min(0.24, dur * 0.13));
    const tMagIn = now + Math.max(0.45, dur * 0.5);
    const tBolt = now + Math.max(0.75, dur * 0.77);

    this.playMetalTransient(ctx, out, tMagOut, 2900, 4.5, 0.05, 0.5, 1300);
    this.playMechSlide(ctx, out, tMagOut + 0.03, 1900, 1100, 2.2, 0.1, 0.46);
    this.playReceiverThud(ctx, out, tMagIn, 220, 88, 0.08, 0.68);
    this.playMetalTransient(ctx, out, tMagIn + 0.015, 2700, 4.6, 0.055, 0.62, 1200);
    this.playMechSlide(ctx, out, tBolt, 1800, 2800, 2.5, 0.09, 0.58);
    this.playMetalTransient(ctx, out, tBolt + 0.07, 3200, 5.0, 0.055, 0.72, 1350);
  }

  // ---------- Weapon Draw / Dry-Fire / Scope / Knife Hit ----------

  public playWeaponDraw(weaponId: WeaponId) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    this.stopReloadAudio();
    this.stopDrawAudio();
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    if (weaponId === 'knife') {
      // Iconic CS 1.6 combat knife unsheathe metallic "SHING!"
      this.playMechSlide(ctx, out, now, 2200, 5600, 4.8, 0.14, 0.56);
      const ring = ctx.createOscillator();
      const ring2 = ctx.createOscillator();
      const g = ctx.createGain();
      ring.type = 'sine';
      ring2.type = 'triangle';
      ring.frequency.setValueAtTime(3450, now + 0.01);
      ring.frequency.exponentialRampToValueAtTime(3280, now + 0.22);
      ring2.frequency.setValueAtTime(5180, now + 0.01);
      ring2.frequency.exponentialRampToValueAtTime(4920, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      ring.connect(g);
      ring2.connect(g);
      g.connect(out);
      ring.start(now);
      ring2.start(now);
      ring.stop(now + 0.25);
      ring2.stop(now + 0.25);
      return;
    }

    if (weaponId === 'ak47') {
      this.playMechSlide(ctx, out, now, 900, 1650, 1.8, 0.09, 0.36);
      this.playMetalTransient(ctx, out, now + 0.08, 2500, 4.2, 0.045, 0.45, 1150);
      this.playMetalTransient(ctx, out, now + 0.16, 3100, 4.8, 0.05, 0.52, 1300);
      return;
    }

    if (weaponId === 'm4a1' || weaponId === 'm4a4') {
      const boltPullBuf = this.audioClipCache.get(M4A1_BOLTPULL_URL);
      if (boltPullBuf) {
        this.playBufferClip(ctx, boltPullBuf, 0, 0.82, {
          maxDurationSec: 0.62,
          fadeOutSec: 0.035,
          trackAs: 'draw',
        });
        return;
      }
      void this.loadAudioClip(M4A1_BOLTPULL_URL, ctx);
      this.playMechSlide(ctx, out, now, 1150, 2100, 2.0, 0.08, 0.34);
      this.playMetalTransient(ctx, out, now + 0.07, 3250, 5.0, 0.04, 0.44, 1650);
      this.playMetalTransient(ctx, out, now + 0.14, 2850, 4.8, 0.045, 0.46, 1400);
      return;
    }

    if (weaponId === 'awp') {
      this.playReceiverThud(ctx, out, now, 145, 58, 0.09, 0.42);
      this.playMechSlide(ctx, out, now + 0.04, 1200, 2100, 2.2, 0.12, 0.42);
      this.playMetalTransient(ctx, out, now + 0.15, 2800, 4.6, 0.055, 0.56, 1250);
      return;
    }

    if (weaponId === 'zeus') {
      this.playMetalTransient(ctx, out, now, 3400, 6.0, 0.03, 0.42, 1800);
      const hum = ctx.createOscillator();
      const g = ctx.createGain();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(520, now + 0.02);
      hum.frequency.exponentialRampToValueAtTime(1480, now + 0.16);
      g.gain.setValueAtTime(0.14, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      hum.connect(g).connect(out);
      hum.start(now + 0.02);
      hum.stop(now + 0.19);
      return;
    }

    if (weaponId === 'deagle') {
      const deployBuf = this.audioClipCache.get(DEAGLE_DEPLOY_URL);
      if (deployBuf) {
        this.playBufferClip(ctx, deployBuf, 0, 0.95, {
          maxDurationSec: 0.42,
          fadeOutSec: 0.035,
          trackAs: 'draw',
        });
        return;
      }
      void this.loadAudioClip(DEAGLE_DEPLOY_URL, ctx);
      this.playMechSlide(ctx, out, now, 1600, 2600, 2.4, 0.07, 0.34);
      this.playMetalTransient(ctx, out, now + 0.06, 3550, 5.4, 0.04, 0.48, 1600);
      return;
    }

    if (weaponId === 'usps') {
      const slideBackBuf = this.audioClipCache.get(USP_SLIDEBACK_URL);
      const slideReleaseBuf = this.audioClipCache.get(USP_SLIDERELEASE_URL);
      if (slideBackBuf && slideReleaseBuf) {
        this.playBufferClip(ctx, slideBackBuf, 0, 0.88, {
          maxDurationSec: 0.25,
          fadeOutSec: 0.03,
          trackAs: 'draw',
        });
        this.playBufferClip(ctx, slideReleaseBuf, 0.21, 0.92, {
          trackAs: 'draw',
        });
        return;
      }
      if (slideReleaseBuf) {
        this.playBufferClip(ctx, slideReleaseBuf, 0.06, 0.92, {
          trackAs: 'draw',
        });
        return;
      }
      void this.loadAudioClip(USP_SLIDEBACK_URL, ctx);
      void this.loadAudioClip(USP_SLIDERELEASE_URL, ctx);
      this.playMechSlide(ctx, out, now, 1600, 2600, 2.4, 0.07, 0.34);
      this.playMetalTransient(ctx, out, now + 0.06, 3550, 5.4, 0.04, 0.48, 1600);
      return;
    }

    if (weaponId === 'glock18' || weaponId === 'p250' || weaponId === 'dual_berettas' || weaponId === 'fiveseven' || weaponId === 'tec9' || weaponId === 'cz75' || weaponId === 'r8') {
      this.playMechSlide(ctx, out, now, 1600, 2600, 2.4, 0.07, 0.34);
      this.playMetalTransient(ctx, out, now + 0.06, 3550, 5.4, 0.04, 0.48, 1600);
      return;
    }

    if (weaponId !== 'c4' && weaponId !== 'hegrenade' && weaponId !== 'flashbang' && weaponId !== 'smoke' && weaponId !== 'molotov' && weaponId !== 'incendiary' && weaponId !== 'decoy') {
      this.playMechSlide(ctx, out, now, 1100, 2000, 2.0, 0.085, 0.36);
      this.playMetalTransient(ctx, out, now + 0.07, 2900, 4.6, 0.045, 0.46, 1300);
      return;
    }

    // C4 / Grenade nylon tactical equip rustle
    this.playMechSlide(ctx, out, now, 1400, 2400, 1.4, 0.09, 0.34);
    this.playMetalTransient(ctx, out, now + 0.05, 3200, 4.5, 0.03, 0.25, 1800);
  }

  public playEmptyClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    // Crisp dry-fire firing pin / hammer click
    this.playMetalTransient(ctx, out, now, 3900, 6.2, 0.028, 0.62, 1650);
    this.playReceiverThud(ctx, out, now, 320, 140, 0.025, 0.32);
  }

  public playScopeZoom(scoped: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    // Authentic CS 1.6 AWP optical scope zoom "tick"
    this.playMetalTransient(
      ctx,
      out,
      now,
      scoped ? 3350 : 2550,
      7.5,
      0.026,
      0.56,
      scoped ? 2100 : 1450
    );
  }

  public playM4a1SilencerToggle(attached: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    this.stopDrawAudio();
    const cached = this.audioClipCache.get(M4A1_SILENCER_ON_URL);
    if (cached) {
      this.playBufferClip(ctx, cached, 0, 0.9, {
        playbackRate: attached ? 1.0 : 0.92,
        maxDurationSec: 0.41,
        trackAs: 'draw',
      });
      return;
    }
    void this.loadAudioClip(M4A1_SILENCER_ON_URL, ctx).then((decoded) => {
      if (decoded && this.masterVolume > 0.01) {
        this.playBufferClip(ctx, decoded, 0, 0.9, {
          playbackRate: attached ? 1.0 : 0.92,
          maxDurationSec: 0.41,
          trackAs: 'draw',
        });
      }
    });
  }

  public playUspsSilencerToggle(attached: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    this.stopDrawAudio();
    const sampleUrl = attached ? USP_SILENCER_ON_URL : USP_SILENCER_OFF_URL;
    const cached = this.audioClipCache.get(sampleUrl);
    if (cached) {
      this.playBufferClip(ctx, cached, 0, 0.95, {
        trackAs: 'draw',
      });
      return;
    }
    void this.loadAudioClip(sampleUrl, ctx).then((decoded) => {
      if (decoded && this.masterVolume > 0.01) {
        this.playBufferClip(ctx, decoded, 0, 0.95, {
          trackAs: 'draw',
        });
      }
    });
  }

  public playKnifeHit(hitFlesh: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    if (hitFlesh) {
      // Deep tactical blade slash impact
      this.playReceiverThud(ctx, out, now, 155, 48, 0.11, 0.85);
      this.playMechSlide(ctx, out, now, 1850, 620, 1.5, 0.095, 0.72);
    } else {
      // Metallic wall spark "ting!"
      this.playMetalTransient(ctx, out, now, 3600, 8.0, 0.085, 0.58, 2200);
      this.playMetalTransient(ctx, out, now + 0.008, 4950, 9.0, 0.075, 0.42, 3100);
    }
  }

  // ---------- Hitmarkers & Footsteps ----------

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    if (headshot) {
      // Authentic CS 1.6 crisp helmet "gush-dink!"
      if (this.noiseBuffer) {
        this.playMechSlide(ctx, out, now, 2200, 850, 1.4, 0.06, 0.48);
      }
      const dink1 = ctx.createOscillator();
      const dink2 = ctx.createOscillator();
      const gain = ctx.createGain();
      dink1.type = 'triangle';
      dink1.frequency.setValueAtTime(2450, now);
      dink1.frequency.exponentialRampToValueAtTime(3450, now + 0.045);
      dink2.type = 'sine';
      dink2.frequency.setValueAtTime(3950, now);
      dink2.frequency.exponentialRampToValueAtTime(2550, now + 0.09);
      gain.gain.setValueAtTime(0.76, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      dink1.connect(gain);
      dink2.connect(gain);
      gain.connect(out);
      dink1.start(now);
      dink2.start(now);
      dink1.stop(now + 0.15);
      dink2.stop(now + 0.15);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.048);
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 0.065);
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
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.36, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.12);
      osc.connect(gain).connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.13);
    });
  }

  public playFootstep(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer || this.masterVolume <= 0.01) return;
    const dScale = Math.max(0, Math.min(1.15, distanceScale));
    if (dScale < 0.04) return;

    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    this.stepAlternator = (this.stepAlternator + 1) % 2;
    const stepPitch = this.stepAlternator === 0 ? 1.0 : 0.91;

    // Layer 1: Solid combat boot heel thump
    const srcLow = ctx.createBufferSource();
    srcLow.buffer = this.pinkNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340 * stepPitch;
    const gainLow = ctx.createGain();
    gainLow.gain.setValueAtTime(0.54 * dScale, now);
    gainLow.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
    srcLow.connect(lp).connect(gainLow).connect(out);
    srcLow.start(now, Math.random() * 0.4);
    srcLow.stop(now + 0.115);

    this.playReceiverThud(ctx, out, now, 118 * stepPitch, 48, 0.07, 0.38 * dScale);

    // Layer 2: Crisp concrete / dusty stone gravel sole crunch
    const srcCrunch = ctx.createBufferSource();
    srcCrunch.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((1450 + Math.random() * 360) * stepPitch, now);
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.075);
    bp.Q.value = 1.35;
    const gainCrunch = ctx.createGain();
    gainCrunch.gain.setValueAtTime(0.56 * dScale, now);
    gainCrunch.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    srcCrunch.connect(bp).connect(gainCrunch).connect(out);
    srcCrunch.start(now, Math.random() * 0.4);
    srcCrunch.stop(now + 0.09);
  }

  // ---------- UI & Match Sounds ----------

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, 2800, 4.0, 0.022, 0.3, 1400);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.028);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playFlashlightClick(on: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, on ? 4200 : 2900, 5.2, 0.026, 0.42, on ? 2200 : 1500);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1580 : 1080, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 980 : 540, now + 0.032);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  public playBuyPurchase() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    // CS 1.6 style tactile ammo-crate / magazine rack purchase confirmation
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, 2600, 4.2, 0.04, 0.44, 1400);
      this.playMechSlide(ctx, out, now + 0.03, 1200, 2200, 2.0, 0.08, 0.4);
      this.playMetalTransient(ctx, out, now + 0.1, 3400, 5.2, 0.045, 0.52, 1650);
    }
    this.playReceiverThud(ctx, out, now + 0.09, 240, 95, 0.06, 0.42);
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
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playRoundGo() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    [440, 587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 1.4;
      bp.Q.value = 2.0;

      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.4, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.16);

      osc.connect(bp).connect(gain).connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.18);
    });

    if (this.delayedRoundWinTimer !== null) {
      window.clearTimeout(this.delayedRoundWinTimer);
      this.delayedRoundWinTimer = null;
    }
    this.bombDefuseVoiceUntil = 0;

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
    const remainingDefuseVoiceMs = Math.max(0, this.bombDefuseVoiceUntil - performance.now());
    const stingerDelaySec = remainingDefuseVoiceMs > 0 ? 1.85 : 0;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = won ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + stingerDelaySec + idx * 0.1);
      gain.gain.setValueAtTime(won ? 0.42 : 0.32, now + stingerDelaySec + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + stingerDelaySec + idx * 0.1 + 0.34);
      osc.connect(gain).connect(out);
      osc.start(now + stingerDelaySec + idx * 0.1);
      osc.stop(now + stingerDelaySec + idx * 0.1 + 0.36);
    });
    if (winnerTeam) {
      const phrase = winnerTeam === 'CT' ? 'Counter-Terrorists win!' : 'Terrorists win!';
      if (remainingDefuseVoiceMs > 0) {
        if (this.delayedRoundWinTimer !== null) {
          window.clearTimeout(this.delayedRoundWinTimer);
        }
        this.delayedRoundWinTimer = window.setTimeout(() => {
          this.delayedRoundWinTimer = null;
          this.speakRadio(phrase, { pitch: 0.76, rate: 1.05, priority: true, fallbackSyllables: 5 });
        }, remainingDefuseVoiceMs);
      } else {
        this.speakRadio(phrase, { pitch: 0.76, rate: 1.05, priority: true, fallbackSyllables: 5 });
      }
    }
  }

  // ---------- Grenades & Tactical Utility ----------

  public playGrenadeThrow(grenadeId?: UtilityWeaponId, speakCallout = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // Pin spoon snap + sleeve throw whoosh
    this.playMetalTransient(ctx, out, now, 3400, 5.0, 0.03, 0.36, 1900);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now + 0.02);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.17);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.56, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter).connect(gain).connect(out);
    src.start(now + 0.02);
    src.stop(now + 0.2);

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
                : grenadeId === 'decoy'
                  ? 'Decoy out!'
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
    // Realistic metallic canister clink on stone
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, 2250, 5.5, 0.042, 0.45 * g, 980);
    }
    this.playReceiverThud(ctx, out, now, 340, 145, 0.04, 0.35 * g);
  }

  public playHeExplosion(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer || this.masterVolume <= 0.01) return;
    const g = Math.max(0.22, Math.min(1.15, distanceScale));
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // 1. Saturated shockwave crack
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackBp = ctx.createBiquadFilter();
    crackBp.type = 'bandpass';
    crackBp.frequency.setValueAtTime(1250, now);
    crackBp.frequency.exponentialRampToValueAtTime(95, now + 0.36);
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.hardClipCurve;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(1.22 * g, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    crack.connect(crackBp).connect(shaper).connect(crackGain).connect(out);
    crack.start(now);
    crack.stop(now + 0.46);

    // 2. Deep low-end concussion & debris rumble
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.pinkNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(760, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 0.95);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.18 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    rumble.connect(filter).connect(gain).connect(out);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(122, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.45);
    subGain.gain.setValueAtTime(1.05 * g, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(subGain).connect(out);

    rumble.start(now);
    rumble.stop(now + 1.02);
    sub.start(now);
    sub.stop(now + 0.5);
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
    filter.frequency.setValueAtTime(1850, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.25);
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.softClipCurve;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(filter).connect(shaper).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 0.34);

    if (blindStrength > 0.2) {
      const ring = ctx.createOscillator();
      const ringGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(4450, now + 0.04);
      ring.frequency.exponentialRampToValueAtTime(3850, now + 1.75);
      ringGain.gain.setValueAtTime(0.32 * blindStrength, now + 0.04);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      ring.connect(ringGain).connect(out);
      ring.start(now + 0.04);
      ring.stop(now + 1.85);
    }
  }

  public playSmoke(distanceScale = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const g = Math.max(0.24, Math.min(1.15, distanceScale));

    this.playMetalTransient(ctx, out, now, 2800, 4.0, 0.04, 0.38 * g, 1400);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3100, now);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 1.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.72 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.36);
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
      osc.frequency.setValueAtTime(freq, now + i * 0.014);
      gain.gain.setValueAtTime(0.32 * g, now + i * 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.014 + 0.075);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.014);
      osc.stop(now + i * 0.014 + 0.085);
    });

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(840, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 1.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.84 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    src.connect(bp).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.15);
  }

  // ---------- C4 Bomb Sounds ----------

  public playBombBeep(urgent = false) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const offsets = urgent ? [0, 0.045] : [0];
    offsets.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'square';
      bp.type = 'bandpass';
      const freq = urgent ? (idx === 0 ? 2950 : 3250) : 2920;
      bp.frequency.value = freq;
      bp.Q.value = 3.5;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(urgent ? 0.56 : 0.44, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(bp).connect(gain).connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.062);
    });
  }

  public playBombPlant() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    // Rapid keypad arming beeps
    [1850, 2100, 2400, 2950].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.32, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.04);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.045);
    });
    this.playBombAudioClip(BOMB_PLANTED_AUDIO_URL, 0.14, 'The bomb has been planted!');
  }

  public playBombDefuseStart() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, 3400, 6.0, 0.035, 0.48, 2000);
    }
    [1480, 1860].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + 0.03 + i * 0.045);
      gain.gain.setValueAtTime(0.28, now + 0.03 + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03 + i * 0.045 + 0.055);
      osc.connect(gain).connect(out);
      osc.start(now + 0.03 + i * 0.045);
      osc.stop(now + 0.03 + i * 0.045 + 0.065);
    });
  }

  public playBombDefuse() {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      this.playMetalTransient(ctx, out, now, 3100, 5.2, 0.04, 0.5, 1450);
    }
    this.bombDefuseVoiceUntil = performance.now() + 1950;
    this.playBombAudioClip(BOMB_DEFUSED_AUDIO_URL, 0.05, 'Bomb has been defused!');
  }

  public playBombExplosion() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.pinkNoiseBuffer || this.masterVolume <= 0.01) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.hardClipCurve;
    const cBp = ctx.createBiquadFilter();
    cBp.type = 'lowpass';
    cBp.frequency.setValueAtTime(980, now);
    cBp.frequency.exponentialRampToValueAtTime(80, now + 0.8);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(1.35, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    crack.connect(cBp).connect(shaper).connect(cGain).connect(out);
    crack.start(now);
    crack.stop(now + 0.95);

    const rumble = ctx.createBufferSource();
    rumble.buffer = this.pinkNoiseBuffer;
    const rLp = ctx.createBiquadFilter();
    rLp.type = 'lowpass';
    rLp.frequency.setValueAtTime(540, now);
    rLp.frequency.exponentialRampToValueAtTime(40, now + 1.45);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(1.25, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    rumble.connect(rLp).connect(rGain).connect(out);
    rumble.start(now);
    rumble.stop(now + 1.55);

    this.playReceiverThud(ctx, out, now, 110, 24, 0.65, 1.1);
  }

  // ---------- Suspenseful Tactical Lobby Music (Procedural Web Audio) ----------

  private ensureLobbyBus(ctx: AudioContext): GainNode {
    const out = this.getOutputNode(ctx);
    if (!this.lobbyMusicBus) {
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, ctx.currentTime);
      bus.connect(out);
      this.lobbyMusicBus = bus;
    }
    return this.lobbyMusicBus;
  }

  private getLobbyTargetVolume(): number {
    return Math.max(0, Math.min(1, this.masterVolume * this.lobbyTargetGain));
  }

  private cancelLobbyFade() {
    if (this.lobbyFadeTimer !== null) {
      window.clearInterval(this.lobbyFadeTimer);
      this.lobbyFadeTimer = null;
    }
  }

  private fadeLobbyAudio(targetVol: number, durationMs = 650, onComplete?: () => void) {
    this.cancelLobbyFade();
    if (!this.lobbyAudioElement) return;
    const audio = this.lobbyAudioElement;
    const startVol = audio.volume;
    const startTime = performance.now();
    const intervalMs = 25;

    this.lobbyFadeTimer = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * progress));
      if (progress >= 1) {
        this.cancelLobbyFade();
        audio.volume = targetVol;
        onComplete?.();
      }
    }, intervalMs);
  }

  private ensureLobbyAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.lobbyAudioElement) {
      try {
        const audio = new Audio('/assets/aistudio/Senja_Tenang_Audio_9f76ee1f.mp3');
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = 0;
        this.lobbyAudioElement = audio;
      } catch (err) {
        console.warn('Lobby audio element init error:', err);
      }
    }
    return this.lobbyAudioElement;
  }

  private detachLobbyUnlockListeners() {
    if (typeof window === 'undefined' || !this.lobbyUnlockBound) return;
    window.removeEventListener('pointerdown', this.lobbyUnlockBound, true);
    window.removeEventListener('touchstart', this.lobbyUnlockBound, true);
    window.removeEventListener('keydown', this.lobbyUnlockBound, true);
    this.lobbyUnlockBound = null;
  }

  private attachLobbyUnlockListeners() {
    if (typeof window === 'undefined' || this.lobbyUnlockBound) return;
    const onUnlock = () => {
      this.detachLobbyUnlockListeners();
      if (this.lobbyMusicWanted && this.lobbyMusicEnabled) {
        this.startLobbyMusic();
      }
    };
    this.lobbyUnlockBound = onUnlock;
    window.addEventListener('pointerdown', onUnlock, { capture: true, passive: true });
    window.addEventListener('touchstart', onUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', onUnlock, { capture: true, passive: true });
  }

  private scheduleLobbyStep(ctx: AudioContext, bus: GainNode, step: number, time: number) {
    // 64-step (4-bar) dark D-Phrygian / tactical suspense loop at 104 BPM
    const stepInBar = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const stepDur = 60 / 104 / 4; // ~0.1442s per 16th

    // Bar root progression: D1 -> D1 -> Eb1 -> C1 (Phrygian bII tension)
    const barRoots = [36.71, 36.71, 38.89, 32.70];
    const barFifths = [110.0, 110.0, 116.54, 98.0];
    const barMinorTop = [174.61, 164.81, 155.56, 146.83]; // F3, E3, Eb3, D3 tension line
    const rootHz = barRoots[bar];

    // 1. Deep cinematic sub-bass swell + ominous pulse on bar downbeats & syncopations
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
      const dur = stepInBar === 0 ? stepDur * 5.6 : stepDur * 3.4;
      const sub = ctx.createOscillator();
      const sub2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      sub.type = 'sawtooth';
      sub2.type = 'triangle';
      sub.frequency.setValueAtTime(rootHz * (stepInBar === 10 ? 1.0 : 1.0), time);
      sub2.frequency.setValueAtTime(rootHz * 2, time);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(stepInBar === 0 ? 185 : 135, time);
      lp.frequency.exponentialRampToValueAtTime(72, time + dur);
      lp.Q.value = 2.6;

      const peak = stepInBar === 0 ? 0.28 : 0.16;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      sub.connect(lp);
      sub2.connect(lp);
      lp.connect(g).connect(bus);
      sub.start(time);
      sub2.start(time);
      sub.stop(time + dur + 0.04);
      sub2.stop(time + dur + 0.04);
    }

    // 2. Dark atmospheric synth string/drone pad (retriggered softly on every bar start)
    if (stepInBar === 0) {
      const padDur = stepDur * 16.4;
      const padNotes = [rootHz * 4, barFifths[bar] * 2, barMinorTop[bar]];
      padNotes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = idx === 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(idx === 1 ? 6 : idx === 2 ? -7 : 0, time);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(340, time);
        lp.frequency.linearRampToValueAtTime(760, time + padDur * 0.45);
        lp.frequency.linearRampToValueAtTime(280, time + padDur);
        lp.Q.value = 1.4;

        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(idx === 2 ? 0.052 : 0.072, time + padDur * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

        osc.connect(lp).connect(g).connect(bus);
        osc.start(time);
        osc.stop(time + padDur + 0.05);
      });
    }

    // 3. Muted tactical Phrygian ostinato (tight plucked synth arpeggio)
    const arpPattern = [
      146.83, 0, 220.0, 233.08,
      146.83, 0, 155.56, 220.0,
      146.83, 0, 220.0, 261.63,
      155.56, 220.0, 146.83, 0,
    ];
    const barShift = bar === 2 ? 1.05946 : bar === 3 ? 0.8909 : 1.0;
    const arpHz = arpPattern[stepInBar];
    if (arpHz > 0) {
      const f = arpHz * barShift;
      const osc = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, time);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(f * 2, time);
      modGain.gain.setValueAtTime(f * 0.45, time);
      modGain.gain.exponentialRampToValueAtTime(1, time + 0.08);
      mod.connect(modGain).connect(osc.frequency);

      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(1450, time);
      bp.frequency.exponentialRampToValueAtTime(320, time + 0.16);
      bp.Q.value = 2.2;

      const accent = stepInBar % 4 === 0 ? 0.082 : 0.052;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(accent, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

      osc.connect(bp).connect(g).connect(bus);
      osc.start(time);
      mod.start(time);
      osc.stop(time + 0.21);
      mod.stop(time + 0.21);
    }

    // 4. Heartbeat / Sub-Taiko Tactical Kick
    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 8 || (bar % 2 === 1 && stepInBar === 11)) {
      const kOsc = ctx.createOscillator();
      const kGain = ctx.createGain();
      const soft = stepInBar === 3 || stepInBar === 11;
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(soft ? 86 : 112, time);
      kOsc.frequency.exponentialRampToValueAtTime(34, time + 0.13);
      kGain.gain.setValueAtTime(soft ? 0.18 : 0.34, time);
      kGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      kOsc.connect(kGain).connect(bus);
      kOsc.start(time);
      kOsc.stop(time + 0.24);
    }

    // 5. Crisp metallic clockwork ticks & muted tactical rim hit
    if (this.noiseBuffer) {
      if (stepInBar % 2 === 0) {
        const hat = ctx.createBufferSource();
        hat.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(stepInBar % 4 === 2 ? 5600 : 4100, time);
        hp.Q.value = 3.2;
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(stepInBar % 4 === 2 ? 0.045 : 0.022, time);
        hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
        hat.connect(hp).connect(hg).connect(bus);
        hat.start(time);
        hat.stop(time + 0.05);
      }

      if (stepInBar === 4 || stepInBar === 12) {
        const rim = ctx.createBufferSource();
        rim.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1950, time);
        bp.Q.value = 2.8;
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(stepInBar === 12 ? 0.085 : 0.058, time);
        rg.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
        rim.connect(bp).connect(rg).connect(bus);
        rim.start(time);
        rim.stop(time + 0.1);
      }
    }

    // 6. Eerie tactical radar / sonar tension ping with fading echoes every 2 bars
    if ((bar === 0 || bar === 2) && stepInBar === 12) {
      const pingFreq = bar === 0 ? 1174.66 : 1244.51; // D6 / Eb6 minor-2nd tension
      [0, 0.28, 0.56].forEach((delay, echoIdx) => {
        const pOsc = ctx.createOscillator();
        const pGain = ctx.createGain();
        pOsc.type = 'sine';
        pOsc.frequency.setValueAtTime(pingFreq, time + delay);
        const amp = 0.045 * Math.pow(0.46, echoIdx);
        pGain.gain.setValueAtTime(0.0001, time + delay);
        pGain.gain.linearRampToValueAtTime(amp, time + delay + 0.008);
        pGain.gain.exponentialRampToValueAtTime(0.0001, time + delay + 0.48);
        pOsc.connect(pGain).connect(bus);
        pOsc.start(time + delay);
        pOsc.stop(time + delay + 0.5);
      });
    }
  }

  private beginLobbyScheduler(ctx: AudioContext) {
    if (this.lobbyMusicTimer !== null) {
      window.clearInterval(this.lobbyMusicTimer);
      this.lobbyMusicTimer = null;
    }
    const bus = this.ensureLobbyBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
    bus.gain.linearRampToValueAtTime(0.55, now + 0.65);

    this.lobbyMusicPlaying = true;
    this.lobbyNextNoteTime = now + 0.05;
    const stepDur = 60 / 104 / 4;

    const pump = () => {
      if (!this.lobbyMusicPlaying || !this.lobbyMusicWanted || !this.lobbyMusicEnabled) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      const lookahead = this.ctx.currentTime + 0.18;
      if (this.lobbyNextNoteTime < this.ctx.currentTime - 0.3) {
        this.lobbyNextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.lobbyNextNoteTime < lookahead) {
        this.scheduleLobbyStep(this.ctx, bus, this.lobbyMusicStep, this.lobbyNextNoteTime);
        this.lobbyMusicStep = (this.lobbyMusicStep + 1) % 64;
        this.lobbyNextNoteTime += stepDur;
      }
    };

    pump();
    this.lobbyMusicTimer = window.setInterval(pump, 70);
  }

  public setLobbyMusicEnabled(enabled: boolean) {
    this.lobbyMusicEnabled = enabled;
    if (!enabled) {
      this.stopLobbyMusic(true);
    } else if (this.lobbyMusicWanted) {
      this.startLobbyMusic();
    }
  }

  public startLobbyMusic() {
    this.lobbyMusicWanted = true;
    if (!this.lobbyMusicEnabled || typeof window === 'undefined') return;

    const audio = this.ensureLobbyAudio();
    if (!audio) return;

    const targetVol = this.getLobbyTargetVolume();

    if (this.lobbyMusicPlaying && !audio.paused && audio.volume > 0.01) {
      return;
    }

    this.lobbyMusicPlaying = true;
    audio.loop = true;

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          this.detachLobbyUnlockListeners();
          if (this.lobbyMusicWanted && this.lobbyMusicEnabled) {
            this.fadeLobbyAudio(targetVol, 800);
          } else {
            audio.pause();
            audio.volume = 0;
          }
        })
        .catch(() => {
          // Autoplay restricted by browser until user interaction
          this.attachLobbyUnlockListeners();
        });
    }
  }

  public stopLobbyMusic(keepWanted = false) {
    if (!keepWanted) {
      this.lobbyMusicWanted = false;
      this.detachLobbyUnlockListeners();
    }
    this.lobbyMusicPlaying = false;

    if (this.lobbyAudioElement) {
      const audio = this.lobbyAudioElement;
      this.fadeLobbyAudio(0, 350, () => {
        try {
          audio.pause();
        } catch {
          // Ignore
        }
      });
    }

    if (this.lobbyMusicTimer !== null) {
      window.clearInterval(this.lobbyMusicTimer);
      this.lobbyMusicTimer = null;
    }
    if (this.ctx && this.lobbyMusicBus) {
      const now = this.ctx.currentTime;
      this.lobbyMusicBus.gain.cancelScheduledValues(now);
      this.lobbyMusicBus.gain.setValueAtTime(Math.max(0.0001, this.lobbyMusicBus.gain.value), now);
      this.lobbyMusicBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    }
  }

  // Legacy stubs kept harmlessly in case any external reference calls them
  public setChristmasMusicEnabled(_enabled: boolean) {
    // Event canceled
  }

  public startChristmasMusic() {
    // Event canceled
  }

  public stopChristmasMusic() {
    // Event canceled
  }
}

export const soundEngine = new SoundEngine();
