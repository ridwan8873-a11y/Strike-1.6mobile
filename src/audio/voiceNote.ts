export interface RecordedVoiceNote {
  audioBase64: string;
  mimeType: string;
  durationMs: number;
}

export interface VoiceRecorderSession {
  stop: () => Promise<RecordedVoiceNote | null>;
  cancel: () => void;
}

export function isVoiceNoteSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(
    navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
  );
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/aac',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca audio'));
    reader.readAsDataURL(blob);
  });
}

function playRadioChirp(high = true): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 1320 : 940, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 150);
  } catch {
    // ignore WebAudio error
  }
}

export async function startVoiceNoteRecording(options?: {
  maxDurationMs?: number;
  onTick?: (elapsedMs: number) => void;
  onAutoStop?: (note: RecordedVoiceNote | null) => void;
}): Promise<VoiceRecorderSession> {
  if (!isVoiceNoteSupported()) {
    throw new Error('Perangkat / browser ini tidak mendukung perekaman suara.');
  }

  const maxDurationMs = options?.maxDurationMs ?? 10000;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      throw new Error('Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan aplikasi.');
    }
    throw new Error('Mikrofon tidak dapat diakses.');
  }

  const mime = pickSupportedAudioMime();
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      audioBitsPerSecond: 20000,
    });
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let finished = false;
  let tickTimer: number | null = null;
  let maxTimer: number | null = null;
  let resolveStop: ((res: RecordedVoiceNote | null) => void) | null = null;

  const cleanup = () => {
    if (tickTimer !== null) {
      window.clearInterval(tickTimer);
      tickTimer = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onstop = async () => {
    cleanup();
    if (cancelled) {
      resolveStop?.(null);
      return;
    }
    const durationMs = Math.max(250, Date.now() - startedAt);
    if (chunks.length === 0 || durationMs < 250) {
      resolveStop?.(null);
      if (!resolveStop) options?.onAutoStop?.(null);
      return;
    }
    const finalMime = recorder.mimeType || mime || 'audio/webm';
    const blob = new Blob(chunks, { type: finalMime });
    if (blob.size < 200 || blob.size > 240_000) {
      resolveStop?.(null);
      if (!resolveStop) options?.onAutoStop?.(null);
      return;
    }
    try {
      const audioBase64 = await blobToBase64(blob);
      const result: RecordedVoiceNote = {
        audioBase64,
        mimeType: finalMime.split(';')[0] || 'audio/webm',
        durationMs,
      };
      if (resolveStop) {
        resolveStop(result);
      } else {
        options?.onAutoStop?.(result);
      }
    } catch {
      resolveStop?.(null);
      if (!resolveStop) options?.onAutoStop?.(null);
    }
  };

  playRadioChirp(true);
  recorder.start(120);

  tickTimer = window.setInterval(() => {
    options?.onTick?.(Math.min(maxDurationMs, Date.now() - startedAt));
  }, 100);

  maxTimer = window.setTimeout(() => {
    if (!finished && recorder.state === 'recording') {
      finished = true;
      recorder.stop();
    }
  }, maxDurationMs);

  return {
    stop: () => {
      if (finished) return Promise.resolve(null);
      finished = true;
      return new Promise<RecordedVoiceNote | null>((resolve) => {
        resolveStop = resolve;
        if (recorder.state === 'recording') {
          recorder.stop();
        } else {
          cleanup();
          resolve(null);
        }
      });
    },
    cancel: () => {
      if (finished) return;
      finished = true;
      cancelled = true;
      if (recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          cleanup();
        }
      } else {
        cleanup();
      }
    },
  };
}

let activeAudioEl: HTMLAudioElement | null = null;
let activePlayingId: string | null = null;
let activeStateCb: ((playingId: string | null) => void) | null = null;

export function stopVoiceNotePlayback(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  activePlayingId = null;
  activeStateCb?.(null);
  activeStateCb = null;
}

export function playVoiceNoteAudio(
  msgId: string,
  audioBase64: string,
  mimeType = 'audio/webm',
  volume = 0.85,
  onStateChange?: (playingId: string | null) => void
): void {
  if (activePlayingId === msgId && activeAudioEl) {
    stopVoiceNotePlayback();
    return;
  }
  stopVoiceNotePlayback();

  try {
    const safeMime = mimeType.startsWith('audio/') ? mimeType : 'audio/webm';
    const audio = new Audio(`data:${safeMime};base64,${audioBase64}`);
    audio.volume = Math.max(0.1, Math.min(1, volume));
    activeAudioEl = audio;
    activePlayingId = msgId;
    activeStateCb = onStateChange || null;
    onStateChange?.(msgId);
    playRadioChirp(true);

    const finish = () => {
      if (activeAudioEl === audio) {
        playRadioChirp(false);
        activeAudioEl = null;
        activePlayingId = null;
        activeStateCb?.(null);
        activeStateCb = null;
      }
    };
    audio.onended = finish;
    audio.onerror = finish;
    void audio.play().catch(finish);
  } catch {
    stopVoiceNotePlayback();
  }
}

export function formatVoiceDuration(ms?: number): string {
  const sec = Math.max(1, Math.round((ms || 1000) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
