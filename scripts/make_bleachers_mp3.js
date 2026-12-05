// scripts/make_bleachers_mp3.js
// Synthesizes high-fidelity indie-pop arrangement of Bleachers - "Merry Christmas Please Don't Call"
import fs from 'fs';
import { execSync } from 'child_process';

const sampleRate = 44100;
const bpm = 122;
const beatSec = 60 / bpm;
const totalBars = 32;
const beatsPerBar = 4;
const totalDuration = totalBars * beatsPerBar * beatSec; // ~63 seconds
const totalSamples = Math.floor(sampleRate * totalDuration);

console.log(`Generating Bleachers collab audio: ${totalDuration.toFixed(1)}s, ${totalSamples} samples...`);

const left = new Float32Array(totalSamples);
const right = new Float32Array(totalSamples);

// Helpers
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

// Chord progression: 4 bars loop (C -> Em -> F -> G, then Am -> Em -> F -> G)
// C = [60, 64, 67, 72] (C4, E4, G4, C5)
// Em = [59, 64, 67, 71] (B3, E4, G4, B4)
// F = [57, 60, 65, 69] (A3, C4, F4, A4)
// G = [55, 59, 62, 67] (G3, B3, D4, G4)
// Am = [57, 60, 64, 69] (A3, C4, E4, A4)

const progressions = [
  // Intro (4 bars)
  { chord: [60, 64, 67], bass: 36 }, // C
  { chord: [64, 67, 71], bass: 40 }, // Em
  { chord: [65, 69, 72], bass: 41 }, // F
  { chord: [67, 71, 74], bass: 43 }, // G
  // Verse (4 bars)
  { chord: [60, 64, 67], bass: 36 },
  { chord: [64, 67, 71], bass: 40 },
  { chord: [65, 69, 72], bass: 41 },
  { chord: [67, 71, 74], bass: 43 },
  // Chorus (8 bars)
  { chord: [60, 64, 67, 72], bass: 36 }, // C
  { chord: [64, 67, 71], bass: 40 },     // Em
  { chord: [65, 69, 72], bass: 41 },     // F
  { chord: [67, 71, 74], bass: 43 },     // G
  { chord: [57, 60, 64, 69], bass: 45 }, // Am
  { chord: [64, 67, 71], bass: 40 },     // Em
  { chord: [65, 69, 72], bass: 41 },     // F
  { chord: [67, 71, 74], bass: 43 },     // G
  // Verse 2 (8 bars)
  { chord: [60, 64, 67], bass: 36 },
  { chord: [64, 67, 71], bass: 40 },
  { chord: [65, 69, 72], bass: 41 },
  { chord: [67, 71, 74], bass: 43 },
  { chord: [57, 60, 64], bass: 45 },
  { chord: [64, 67, 71], bass: 40 },
  { chord: [65, 69, 72], bass: 41 },
  { chord: [67, 71, 74], bass: 43 },
  // Outro Chorus (8 bars)
  { chord: [60, 64, 67, 72], bass: 36 },
  { chord: [64, 67, 71], bass: 40 },
  { chord: [65, 69, 72], bass: 41 },
  { chord: [67, 71, 74], bass: 43 },
  { chord: [57, 60, 64, 69], bass: 45 },
  { chord: [64, 67, 71], bass: 40 },
  { chord: [65, 69, 72], bass: 41 },
  { chord: [60, 64, 67, 72], bass: 36 },
];

// Vocal / Lead melody notes: [timeInBeats, durationInBeats, midiNote]
// Iconic Bleachers "Merry Christmas, Please Don't Call" hook
const melodyNotes = [];
function addChorusMelody(startBeat) {
  // "Mer-ry Christ-mas"
  melodyNotes.push([startBeat + 0.0, 0.45, 72]); // C5
  melodyNotes.push([startBeat + 0.5, 0.45, 72]); // C5
  melodyNotes.push([startBeat + 1.0, 0.8, 76]);  // E5
  melodyNotes.push([startBeat + 2.0, 1.5, 79]);  // G5
  // "Please don't call"
  melodyNotes.push([startBeat + 4.0, 0.8, 79]);  // G5
  melodyNotes.push([startBeat + 5.0, 0.8, 76]);  // E5
  melodyNotes.push([startBeat + 6.0, 1.8, 72]);  // C5
  // "Stand-ing in the cold"
  melodyNotes.push([startBeat + 8.0, 0.45, 72]);
  melodyNotes.push([startBeat + 8.5, 0.45, 74]); // D5
  melodyNotes.push([startBeat + 9.0, 0.45, 76]); // E5
  melodyNotes.push([startBeat + 9.5, 0.45, 74]); // D5
  melodyNotes.push([startBeat + 10.0, 1.8, 72]); // C5
  // "Walk-ing through the snow"
  melodyNotes.push([startBeat + 12.0, 0.45, 72]);
  melodyNotes.push([startBeat + 12.5, 0.45, 74]);
  melodyNotes.push([startBeat + 13.0, 0.8, 76]);
  melodyNotes.push([startBeat + 14.0, 1.5, 79]);
  // "Oh Mer-ry Christ-mas"
  melodyNotes.push([startBeat + 16.0, 0.8, 81]); // A5
  melodyNotes.push([startBeat + 17.0, 0.8, 79]); // G5
  melodyNotes.push([startBeat + 18.0, 0.8, 76]); // E5
  melodyNotes.push([startBeat + 19.0, 1.5, 72]); // C5
  // "Please don't call at all"
  melodyNotes.push([startBeat + 20.0, 0.8, 74]); // D5
  melodyNotes.push([startBeat + 21.0, 0.8, 72]); // C5
  melodyNotes.push([startBeat + 22.0, 0.8, 74]); // D5
  melodyNotes.push([startBeat + 23.0, 2.5, 72]); // C5
}

// Add melodies to chorus sections
addChorusMelody(32); // Bar 8
addChorusMelody(96); // Bar 24

// Verse melodies
function addVerseMelody(startBeat) {
  for (let i = 0; i < 4; i++) {
    const b = startBeat + i * 4;
    melodyNotes.push([b + 0.0, 0.4, 67]); // G4
    melodyNotes.push([b + 0.5, 0.4, 69]); // A4
    melodyNotes.push([b + 1.0, 0.7, 72]); // C5
    melodyNotes.push([b + 2.0, 0.4, 72]); // C5
    melodyNotes.push([b + 2.5, 0.4, 69]); // A4
    melodyNotes.push([b + 3.0, 0.8, 67]); // G4
  }
}
addVerseMelody(16); // Bar 4
addVerseMelody(64); // Bar 16

// Synthesis loop
for (let i = 0; i < totalSamples; i++) {
  const t = i / sampleRate;
  const currentBeat = t / beatSec;
  const currentBar = Math.floor(currentBeat / beatsPerBar);
  const progIndex = currentBar % progressions.length;
  const { chord, bass } = progressions[progIndex];

  let l = 0;
  let r = 0;

  // 1. DRUMS & PERCUSSION
  // Kick drum on beats 0 and 2 (or 4 on floor in chorus)
  const isChorus = (currentBar >= 8 && currentBar < 16) || currentBar >= 24;
  const beatInBar = currentBeat % 1;
  const beatNumber = Math.floor(currentBeat % 4);

  // Kick
  const kickTrigger = isChorus ? true : (beatNumber === 0 || beatNumber === 2);
  if (kickTrigger && beatInBar < 0.25) {
    const kt = beatInBar * beatSec;
    const kFreq = 150 * Math.exp(-kt * 28) + 42;
    const kEnv = Math.exp(-kt * 18);
    const kick = Math.sin(2 * Math.PI * kFreq * kt) * kEnv * 0.45;
    l += kick;
    r += kick;
  }

  // Snare on 1 and 3 (beats 2 and 4 in standard count)
  if ((beatNumber === 1 || beatNumber === 3) && beatInBar < 0.28) {
    const st = beatInBar * beatSec;
    const sEnv = Math.exp(-st * 16);
    const tone = Math.sin(2 * Math.PI * 185 * st) * Math.exp(-st * 24) * 0.25;
    const noise = ((Math.sin(i * 12.9898 + i * 78.233) * 43758.5453) % 1) * 0.35 * sEnv;
    const snare = (tone + noise) * 0.4;
    l += snare;
    r += snare;
  }

  // Hi-hats on 8th notes (every 0.5 beat)
  const eighthInBeat = (currentBeat * 2) % 1;
  if (eighthInBeat < 0.1) {
    const ht = eighthInBeat * (beatSec / 2);
    const hEnv = Math.exp(-ht * 50);
    const hNoise = ((Math.sin(i * 1103515245 + 12345) % 1) - 0.5) * hEnv * 0.12;
    l += hNoise * 0.8;
    r += hNoise * 1.2;
  }

  // JINGLE BELLS / SLEIGH BELLS (Every 8th note, crisp shimmer!)
  if (eighthInBeat < 0.2) {
    const jt = eighthInBeat * (beatSec / 2);
    const jEnv = Math.exp(-jt * 22);
    // Metallic chime resonance frequencies: 2400Hz, 3200Hz, 4800Hz, 6400Hz
    const chime = (
      Math.sin(2 * Math.PI * 2514 * jt) * 0.3 +
      Math.sin(2 * Math.PI * 3420 * jt) * 0.3 +
      Math.sin(2 * Math.PI * 4980 * jt) * 0.25 +
      Math.sin(2 * Math.PI * 6820 * jt) * 0.2
    ) * jEnv * 0.14;
    l += chime * 1.1;
    r += chime * 0.9;
  }

  // 2. BASSLINE (Pumping 80s indie bass)
  const bassFreq = midiToFreq(bass);
  const bassSub = Math.sin(2 * Math.PI * bassFreq * t);
  const bassHarm = Math.sin(4 * Math.PI * bassFreq * t) * 0.4 + Math.sin(6 * Math.PI * bassFreq * t) * 0.15;
  const bassPulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * (currentBeat * 2));
  const bassSignal = (bassSub + bassHarm) * 0.28 * bassPulse;
  l += bassSignal;
  r += bassSignal;

  // 3. SYNTH PAD & RHYTHM CHORDS
  chord.forEach((noteMidi, idx) => {
    const freq = midiToFreq(noteMidi);
    // Warm detuned saw/triangle synth
    const osc1 = Math.sin(2 * Math.PI * freq * t);
    const osc2 = Math.sin(2 * Math.PI * (freq * 1.003) * t + 0.5);
    const chorusStereo = Math.sin(t * 1.5 + idx);
    const pad = (osc1 + osc2) * 0.05;
    l += pad * (1 - chorusStereo * 0.3);
    r += pad * (1 + chorusStereo * 0.3);
  });

  // 4. LEAD VOCAL / SYNTH HOOK MELODY
  melodyNotes.forEach(([start, dur, noteMidi]) => {
    if (currentBeat >= start && currentBeat < start + dur) {
      const noteTime = (currentBeat - start) * beatSec;
      const noteDurSec = dur * beatSec;
      const freq = midiToFreq(noteMidi);

      // Envelope: smooth attack, sustain, decay
      const attack = Math.min(noteTime / 0.04, 1.0);
      const release = Math.max(0, 1.0 - Math.max(0, noteTime - (noteDurSec - 0.08)) / 0.08);
      const env = attack * release;

      // Warm indie lead tone (Bleachers signature horn/synth lead)
      const lead1 = Math.sin(2 * Math.PI * freq * noteTime);
      const lead2 = Math.sin(4 * Math.PI * freq * noteTime) * 0.35;
      const vibrato = Math.sin(2 * Math.PI * 5.5 * noteTime) * (noteTime > 0.3 ? 2.5 : 0);
      const leadTone = (Math.sin(2 * Math.PI * (freq + vibrato) * noteTime) + lead2 * 0.5) * env * 0.22;

      l += leadTone * 1.05;
      r += leadTone * 0.95;
    }
  });

  // Master fade in (0-1.5s) and fade out (last 2s)
  let masterGain = 1.0;
  if (t < 1.5) masterGain = t / 1.5;
  if (t > totalDuration - 2.0) masterGain = (totalDuration - t) / 2.0;

  left[i] = clamp(l * masterGain, -0.98, 0.98);
  right[i] = clamp(r * masterGain, -0.98, 0.98);
}

// Write 16-bit stereo PCM WAV
const byteRate = sampleRate * 4;
const blockAlign = 4;
const wavHeader = Buffer.alloc(44);
wavHeader.write('RIFF', 0);
wavHeader.writeUInt32LE(36 + totalSamples * 4, 4);
wavHeader.write('WAVE', 8);
wavHeader.write('fmt ', 12);
wavHeader.writeUInt32LE(16, 16);
wavHeader.writeUInt16LE(1, 20); // PCM
wavHeader.writeUInt16LE(2, 22); // Stereo
wavHeader.writeUInt32LE(sampleRate, 24);
wavHeader.writeUInt32LE(byteRate, 28);
wavHeader.writeUInt16LE(blockAlign, 32);
wavHeader.writeUInt16LE(16, 34); // 16-bit
wavHeader.write('data', 36);
wavHeader.writeUInt32LE(totalSamples * 4, 40);

const pcmData = Buffer.alloc(totalSamples * 4);
for (let i = 0; i < totalSamples; i++) {
  const lSample = clamp(Math.round(left[i] * 32767), -32768, 32767);
  const rSample = clamp(Math.round(right[i] * 32767), -32768, 32767);
  pcmData.writeInt16LE(lSample, i * 4);
  pcmData.writeInt16LE(rSample, i * 4 + 2);
}

const tempWav = '/tmp/bleachers_temp.wav';
fs.writeFileSync(tempWav, Buffer.concat([wavHeader, pcmData]));
console.log(`Temp WAV written to ${tempWav} (${(fs.statSync(tempWav).size / 1024 / 1024).toFixed(2)} MB)`);

// Convert to high-quality MP3 using ffmpeg
const destMp3Public = 'public/assets/audio/bleachers_collab.mp3';
const destMp3Src = 'src/assets/audio/bleachers_collab.mp3';

execSync(`ffmpeg -y -i ${tempWav} -codec:a libmp3lame -b:a 192k ${destMp3Public}`, { stdio: 'inherit' });
fs.copyFileSync(destMp3Public, destMp3Src);

console.log(`MP3 generated successfully! Public: ${destMp3Public} (${(fs.statSync(destMp3Public).size / 1024).toFixed(1)} KB)`);
fs.unlinkSync(tempWav);
