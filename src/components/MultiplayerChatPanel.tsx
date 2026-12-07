import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Mic,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  formatVoiceDuration,
  isVoiceNoteSupported,
  playVoiceNoteAudio,
  startVoiceNoteRecording,
  stopVoiceNotePlayback,
  type RecordedVoiceNote,
  type VoiceRecorderSession,
} from '../audio/voiceNote';
import { mpClient } from '../network/multiplayerClient';
import type { MpChatMessage } from '../types/multiplayer';

import type { TeamId } from '../types/game';

interface MultiplayerChatPanelProps {
  messages: MpChatMessage[];
  myClientId: string | null;
  volume?: number;
  autoPlayVoice: boolean;
  onToggleAutoPlayVoice?: () => void;
  onInputFocusChange?: (focused: boolean) => void;
  compact?: boolean;
  title?: string;
  onClose?: () => void;
  onSendMessage?: (msg: MpChatMessage) => void;
  senderName?: string;
  senderTeam?: TeamId;
}

const QUICK_CALLOUTS = [
  'Rush A!',
  'Rush B!',
  'Butuh Backup!',
  'Awas Sniper!',
  'C4 Aman!',
  'Nice Shot!',
];

export const MultiplayerChatPanel: React.FC<MultiplayerChatPanelProps> = ({
  messages,
  myClientId,
  volume = 0.85,
  autoPlayVoice,
  onToggleAutoPlayVoice,
  onInputFocusChange,
  compact = false,
  title = 'Komunikasi Tim & Voisnot',
  onClose,
  onSendMessage,
  senderName = 'Player',
  senderTeam = 'CT',
}) => {
  const [text, setText] = useState('');
  const [scope, setScope] = useState<'all' | 'team'>('all');
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<VoiceRecorderSession | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  const sendTextMessage = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    soundEngine.playUiClick();
    const msgId = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const chatMsg: MpChatMessage = {
      id: msgId,
      clientMsgId: msgId,
      senderId: myClientId || 'local_player',
      senderName,
      senderTeam,
      scope,
      kind: 'text',
      text: clean.slice(0, 240),
      timestamp: Date.now(),
    };
    onSendMessage?.(chatMsg);
    if (mpClient.currentRoom && mpClient.connected) {
      mpClient.send({
        type: 'mp:chat_send',
        clientMsgId: chatMsg.id,
        kind: 'text',
        text: clean.slice(0, 240),
        scope,
      });
    }
    setText('');
  };

  const dispatchVoiceNote = (note: RecordedVoiceNote | null) => {
    setRecording(false);
    setElapsedMs(0);
    recorderRef.current = null;
    if (!note) {
      setMicError('Rekaman terlalu singkat atau gagal diproses.');
      return;
    }
    soundEngine.playRadioChirp();
    const vnId = `vn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const voiceMsg: MpChatMessage = {
      id: vnId,
      clientMsgId: vnId,
      senderId: myClientId || 'local_player',
      senderName,
      senderTeam,
      scope,
      kind: 'voice',
      audioBase64: note.audioBase64,
      mimeType: note.mimeType,
      durationMs: note.durationMs,
      timestamp: Date.now(),
    };
    onSendMessage?.(voiceMsg);
    if (mpClient.currentRoom && mpClient.connected) {
      mpClient.send({
        type: 'mp:chat_send',
        clientMsgId: voiceMsg.id,
        kind: 'voice',
        audioBase64: note.audioBase64,
        mimeType: note.mimeType,
        durationMs: note.durationMs,
        scope,
      });
    }
  };

  const handleStartRecord = async () => {
    if (recording) return;
    setMicError(null);
    stopVoiceNotePlayback();
    try {
      setRecording(true);
      setElapsedMs(0);
      const session = await startVoiceNoteRecording({
        maxDurationMs: 10000,
        onTick: (ms) => setElapsedMs(ms),
        onAutoStop: (note) => dispatchVoiceNote(note),
      });
      recorderRef.current = session;
    } catch (err) {
      setRecording(false);
      setElapsedMs(0);
      setMicError(err instanceof Error ? err.message : 'Gagal memulai mikrofon.');
    }
  };

  const handleStopAndSendRecord = async () => {
    const session = recorderRef.current;
    if (!session) {
      setRecording(false);
      return;
    }
    const note = await session.stop();
    dispatchVoiceNote(note);
  };

  const handleCancelRecord = () => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setElapsedMs(0);
  };

  const micSupported = isVoiceNoteSupported();

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-lg border border-[#525f48] bg-[#161b13]/95 text-[#dbe6d0] shadow-xl ${
        compact ? 'h-full' : 'h-64 sm:h-72'
      }`}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#2c3425] bg-[#22281d] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-display text-[11px] font-extrabold tracking-wide text-[#e7efe0]">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setScope((s) => (s === 'all' ? 'team' : 'all'));
            }}
            className={`rounded border px-2 py-0.5 text-[10px] font-bold transition ${
              scope === 'team'
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {scope === 'team' ? 'TIM SAJA' : 'SEMUA'}
          </button>

          {onToggleAutoPlayVoice && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onToggleAutoPlayVoice();
              }}
              className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                autoPlayVoice
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/15 bg-white/5 text-slate-400'
              }`}
              title="Putar otomatis voice note masuk"
            >
              {autoPlayVoice ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              <span className="hidden sm:inline">{autoPlayVoice ? 'Auto VN' : 'Mute VN'}</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-white/15 bg-white/5 p-0.5 text-slate-300 hover:bg-red-500/30 hover:text-white"
              aria-label="Tutup Chat"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2 text-xs">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[11px] text-[#7c8c6f]">
            Belum ada pesan. Kirim chat atau tekan tombol Mic untuk mengirim Voisnot!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = myClientId ? m.senderId === myClientId : false;
            const isPlaying = playingId === m.id;
            const teamCls = m.senderTeam === 'CT' ? 'text-sky-400' : 'text-amber-400';

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-lg border px-2.5 py-1.5 ${
                    isMine
                      ? 'border-amber-400/35 bg-[#2a3322]'
                      : 'border-[#38422f] bg-[#1d2219]'
                  }`}
                >
                  <div className="mb-0.5 flex items-center gap-1.5 text-[10px]">
                    <span className={`font-extrabold ${teamCls}`}>
                      [{m.senderTeam}] {m.senderName}
                    </span>
                    {m.scope === 'team' && (
                      <span className="rounded bg-sky-500/20 px-1 text-[9px] font-bold text-sky-300">
                        TEAM
                      </span>
                    )}
                  </div>

                  {m.kind === 'text' ? (
                    <div className="break-words text-xs text-[#edf3e7]">{m.text}</div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!m.audioBase64) return;
                        playVoiceNoteAudio(
                          m.id,
                          m.audioBase64,
                          m.mimeType,
                          volume,
                          (id) => setPlayingId(id)
                        );
                      }}
                      className={`mt-0.5 flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                        isPlaying
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                          : 'border-[#4b5740] bg-[#131710] text-amber-300 hover:bg-[#1f261a]'
                      }`}
                    >
                      {isPlaying ? (
                        <Square className="h-3 w-3 fill-current text-emerald-300" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                      )}
                      <span>{isPlaying ? 'Memutar Voisnot...' : 'Voisnot'}</span>
                      <span className="font-mono-hud text-[10px] text-[#9eb08d]">
                        {formatVoiceDuration(m.durationMs)}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Quick Tactical Callouts */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-t border-[#262d20] bg-[#1a1f16] px-2 py-1">
        {QUICK_CALLOUTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendTextMessage(q)}
            className="shrink-0 rounded border border-[#444f3a] bg-[#252c1f] px-2 py-0.5 text-[10px] font-bold text-[#c7d6b9] hover:border-amber-400/50 hover:text-amber-300"
          >
            {q}
          </button>
        ))}
      </div>

      {micError && (
        <div className="flex items-center justify-between bg-red-950/90 px-2.5 py-1 text-[10px] font-semibold text-red-200">
          <span>{micError}</span>
          <button type="button" onClick={() => setMicError(null)} className="text-red-300">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Composer: Text Input OR Active Recording Bar */}
      <div className="shrink-0 border-t border-[#2c3425] bg-[#1c2218] p-2">
        {recording ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-red-400/60 bg-red-950/40 px-2.5 py-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-red-200">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
              <span>Merekam Voisnot...</span>
              <span className="font-mono-hud text-amber-300">
                {formatVoiceDuration(elapsedMs)} / 0:10
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCancelRecord}
                className="flex items-center gap-1 rounded border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/20"
              >
                <Trash2 className="h-3 w-3" />
                <span>Batal</span>
              </button>
              <button
                type="button"
                onClick={handleStopAndSendRecord}
                className="flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Kirim</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTextMessage(text);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              maxLength={240}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => onInputFocusChange?.(true)}
              onBlur={() => onInputFocusChange?.(false)}
              placeholder="Ketik pesan ke tim/room..."
              className="min-w-0 flex-1 rounded border border-[#4a5640] bg-[#10140d] px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
            />
            {micSupported && (
              <button
                type="button"
                onClick={handleStartRecord}
                className="flex shrink-0 items-center gap-1 rounded border border-rose-400/50 bg-rose-500/20 px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/35"
                title="Rekam Voisnot (maks 10 detik)"
              >
                <Mic className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Voisnot</span>
              </button>
            )}
            <button
              type="submit"
              disabled={!text.trim()}
              className="flex shrink-0 items-center gap-1 rounded bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"
              aria-label="Kirim Chat"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
