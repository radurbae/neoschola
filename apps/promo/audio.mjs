import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 48000;
const DURATION_SEC = 34.0;
const NUM_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);
const TWO_PI = Math.PI * 2;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Deterministic PRNG for clean repeatable shaker/noise sweeps
function createRng(seed = 1337) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function addStereoSample(left, right, idx, val, pan = 0) {
  if (idx < 0 || idx >= NUM_SAMPLES) return;
  const p = Math.max(-1, Math.min(1, pan));
  const angle = (p + 1) * 0.25 * Math.PI;
  left[idx] += val * Math.cos(angle);
  right[idx] += val * Math.sin(angle);
}

/**
 * Warm Rhodes/electric piano note with gentle attack and bell-like upper partial.
 */
function renderRhodesNote(left, right, startTime, duration, midi, amp, pan = 0, brightness = 1.0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(0.012 * SAMPLE_RATE);
  const release = Math.floor(0.18 * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;

    let env = 1.0;
    if (i < attack) {
      env = i / attack;
    } else if (i > len - release) {
      env = Math.max(0, (len - i) / release);
    }
    const decay = Math.exp(-t * 1.45);
    const tine = Math.exp(-t * 12.0) * 0.22 * brightness;

    const fundamental = Math.sin(TWO_PI * freq * t);
    const harm2 = Math.sin(TWO_PI * freq * 2 * t) * 0.28 * brightness;
    const harm3 = Math.sin(TWO_PI * freq * 3 * t) * 0.08 * brightness;
    const bell = Math.sin(TWO_PI * freq * 4 * t) * tine;

    const val = (fundamental + harm2 + harm3 + bell) * env * decay * amp;
    addStereoSample(left, right, idx, val, pan);
  }
}

/**
 * Gentle marimba/kalimba pluck for melodic movement.
 */
function renderMarimbaPluck(left, right, startTime, midi, amp, pan = 0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.45 * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(0.004 * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const env = (i < attack ? i / attack : 1) * Math.exp(-t * 9.5);
    const overtone = Math.sin(TWO_PI * freq * 3.98 * t) * Math.exp(-t * 32.0) * 0.3;
    const val = (Math.sin(TWO_PI * freq * t) + overtone) * env * amp;
    addStereoSample(left, right, idx, val, pan);
  }
}

/**
 * Clean warm sub-bass note.
 */
function renderSubBass(left, right, startTime, duration, midi, amp) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(0.015 * SAMPLE_RATE);
  const release = Math.floor(0.09 * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (i < attack) env = i / attack;
    else if (i > len - release) env = Math.max(0, (len - i) / release);
    const decay = Math.exp(-t * 1.1);
    const val =
      (Math.sin(TWO_PI * freq * t) + 0.16 * Math.sin(TWO_PI * freq * 2 * t)) *
      env *
      decay *
      amp;
    addStereoSample(left, right, idx, val, 0);
  }
}

/**
 * Soft punchy kick (110Hz -> 44Hz).
 */
function renderKick(left, right, startTime, amp) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.14 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const freq = 44 + 68 * Math.exp(-t * 36);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * 22) * (i < 48 ? i / 48 : 1);
    const click = Math.exp(-t * 180) * 0.2;
    const val = (Math.sin(phase) + click) * env * amp;
    addStereoSample(left, right, idx, val, 0);
  }
}

/**
 * Crisp muted snap / rim on beats 2 and 4.
 */
function renderSnap(left, right, startTime, amp, rng) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.085 * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const body = Math.sin(TWO_PI * 195 * t) * Math.exp(-t * 45) * 0.45;
    const rawNoise = rng() * 2 - 1;
    lp = lp * 0.35 + rawNoise * 0.65;
    const hp = rawNoise - lp;
    const snap = hp * Math.exp(-t * 58) * 0.75;
    addStereoSample(left, right, idx, (body + snap) * amp, 0.05);
  }
}

/**
 * Airy soft 16th shaker with stereo alternation.
 */
function renderShaker(left, right, startTime, amp, pan, rng) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.045 * SAMPLE_RATE);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const n = rng() * 2 - 1;
    const hp = n - prev * 0.85;
    prev = n;
    const env = (i < 60 ? i / 60 : 1) * Math.exp(-t * 85);
    addStereoSample(left, right, idx, hp * env * amp, pan);
  }
}

/**
 * Soft rising sine blip for chat bubbles and domino cascade.
 */
function renderSineBlip(left, right, startTime, fStart, fEnd, durSec, amp, pan = 0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  const attack = Math.floor(0.004 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const p = i / len;
    const freq = fStart + (fEnd - fStart) * p;
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < attack ? i / attack : 1) * Math.pow(1 - p, 1.8);
    const val = (Math.sin(phase) + 0.15 * Math.sin(phase * 2)) * env * amp;
    addStereoSample(left, right, idx, val, pan);
  }
}

/**
 * Tactile UI click/tap sound.
 */
function renderUiTap(left, right, startTime, amp = 0.22, pitch = 1.0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.042 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const freq = (1200 * pitch) * Math.exp(-t * 40) + 320;
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < 36 ? i / 36 : 1) * Math.exp(-t * 110);
    addStereoSample(left, right, idx, Math.sin(phase) * env * amp, 0);
  }
}

/**
 * Bandpass-filtered noise sweep for risers and scene swooshes.
 */
function renderNoiseSweep(left, right, startTime, durSec, fStart, fEnd, amp, panStart, panEnd, rng) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let y1 = 0;
  let y2 = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const p = i / len;
    const white = rng() * 2 - 1;
    // Pink approximation
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.25;

    const fc = fStart * Math.pow(fEnd / fStart, p);
    const f = Math.min(0.85, (2 * Math.sin(Math.PI * fc / SAMPLE_RATE)));
    const q = 0.35;
    const hp = pink - y2 - q * y1;
    y1 += f * hp;
    y2 += f * y1;

    const env = Math.sin(Math.PI * p) * Math.pow(p < 0.75 ? 1 : (1 - p) / 0.25, 0.7);
    const pan = panStart + (panEnd - panStart) * p;
    addStereoSample(left, right, idx, y1 * env * amp, pan);
  }
}

/**
 * Clean warm confirmation chime (two-note harmonic bell).
 */
function renderChime(left, right, startTime, midiA, midiB, amp = 0.18) {
  renderMarimbaPluck(left, right, startTime, midiA, amp, -0.15);
  renderMarimbaPluck(left, right, startTime + 0.085, midiB, amp * 1.1, 0.18);
}

/**
 * Generate 34.0s 48kHz 16-bit Stereo PCM WAV soundtrack + synced UI SFX.
 */
export function generateAudio(outputWavPath) {
  const left = new Float32Array(NUM_SAMPLES);
  const right = new Float32Array(NUM_SAMPLES);
  const rng = createRng(20261125);

  const BEAT = 0.5; // 120 BPM
  const BAR = 2.0;  // 4 beats = 2.0s

  // Fmaj7 -> G6 -> Em7 -> Am9 (warm, modern uplifting SaaS palette)
  const CHORDS = [
    { root: 41, notes: [60, 64, 65, 69] }, // Fmaj7: C4 E4 F4 A4
    { root: 43, notes: [62, 64, 67, 71] }, // G6:    D4 E4 G4 B4
    { root: 40, notes: [59, 62, 64, 67] }, // Em7:   B3 D4 E4 G4
    { root: 45, notes: [59, 60, 64, 67] }, // Am9:   B3 C4 E4 G4
  ];

  // Musical arrangement across 17 bars (34.0s)
  for (let bar = 0; bar < 17; bar++) {
    const barStart = bar * BAR;
    const isFinalBar = bar === 16;
    const chord = isFinalBar
      ? { root: 36, notes: [60, 64, 67, 71, 74] } // Resolved warm Cmaj9
      : CHORDS[bar % CHORDS.length];

    // Dynamics envelope by section
    const inAct1 = barStart < 5.0;
    const inOutroHold = barStart >= 30.0;
    const chordAmp = inAct1 ? 0.065 : inOutroHold ? 0.085 : 0.115;
    const brightness = inAct1 ? 0.45 : inOutroHold ? 0.72 : 1.0;

    // Warm Rhodes syncopated stabs: beats 0, 1.5, 3.0 (final bar sustained)
    if (isFinalBar) {
      chord.notes.forEach((m, idx) => {
        renderRhodesNote(left, right, barStart, 1.9, m, chordAmp * 0.9, (idx - 2) * 0.15, 0.75);
      });
    } else {
      const hits = [
        { offset: 0.0, dur: 0.72, scale: 1.0 },
        { offset: 0.75, dur: 0.72, scale: 0.76 },
        { offset: 1.5, dur: 0.48, scale: 0.65 },
      ];
      for (const hit of hits) {
        const t = barStart + hit.offset;
        if (t >= 4.7 && t < 5.45) continue; // Clear space for riser drop
        chord.notes.forEach((m, idx) => {
          renderRhodesNote(
            left,
            right,
            t,
            hit.dur,
            m,
            chordAmp * hit.scale,
            (idx - 1.5) * 0.14,
            brightness
          );
        });
      }
    }

    // Sub-bass (enters strongly at 5.5s, resolved at 32s)
    if (barStart >= 5.5 && barStart < 32.0) {
      renderSubBass(left, right, barStart, 1.4, chord.root, 0.18);
      if (!inOutroHold) {
        renderSubBass(left, right, barStart + 1.5, 0.45, chord.root, 0.11);
      }
    } else if (isFinalBar) {
      renderSubBass(left, right, barStart, 1.9, chord.root, 0.15);
    }

    // Gentle marimba arpeggio (5.5s - 28.0s)
    if (barStart >= 5.5 && barStart < 28.0) {
      const arpSteps = [0, 1, 2, 3, 2, 1, 3, 2];
      arpSteps.forEach((nIdx, step) => {
        const t = barStart + step * 0.25;
        if (t < 5.5 || t >= 26.5) return;
        const midi = chord.notes[nIdx % chord.notes.length] + 12;
        const pan = step % 2 === 0 ? -0.28 : 0.28;
        renderMarimbaPluck(left, right, t, midi, 0.052, pan);
      });
    }

    // Minimal clean percussion
    for (let beat = 0; beat < 4; beat++) {
      const bt = barStart + beat * BEAT;
      if (bt >= 4.65 && bt < 5.48) continue; // Break for match-cut drop
      if (bt >= 30.5) continue;              // Clean calm CTA ending

      if (inAct1) {
        // Subtle tense pulse in Act 1
        if (beat === 0 || beat === 2) {
          renderKick(left, right, bt, bt >= 0.5 ? 0.16 : 0.08);
        }
      } else {
        // Crisp modern groove from 5.5s to 30.5s
        if (beat === 0 || beat === 2) {
          renderKick(left, right, bt, 0.25);
        }
        if (beat === 1 || beat === 3) {
          renderSnap(left, right, bt, 0.13, rng);
        }
        // Subtle 16th shakers
        for (let sub = 0; sub < 2; sub++) {
          const st = bt + sub * 0.25;
          if (st >= 5.5 && st < 30.0) {
            renderShaker(left, right, st, sub === 0 ? 0.025 : 0.04, sub === 0 ? -0.35 : 0.35, rng);
          }
        }
      }
    }
  }

  // Exact frame-synced UI SFX matching scene.html choreography
  // 1. Act 1 chat bubble pops (1.50s, 2.00s, 2.50s, 3.00s, 3.50s)
  const chatPops = [
    { t: 1.50, f0: 460, f1: 680, pan: -0.25 },
    { t: 2.00, f0: 510, f1: 740, pan: 0.22 },
    { t: 2.50, f0: 560, f1: 810, pan: -0.18 },
    { t: 3.00, f0: 620, f1: 890, pan: 0.25 },
    { t: 3.50, f0: 680, f1: 980, pan: -0.1 },
  ];
  for (const pop of chatPops) {
    renderSineBlip(left, right, pop.t, pop.f0, pop.f1, 0.055, 0.16, pop.pan);
  }

  // 2. Act 1 -> Act 2 tension riser & crisp drop chime
  renderNoiseSweep(left, right, 4.70, 0.80, 320, 2800, 0.30, -0.2, 0.2, rng);
  renderChime(left, right, 5.50, 72, 79, 0.20); // C5 -> G5 bright brand reveal

  // 3. Scene transition airy swooshes
  for (const t of [8.50, 14.50, 20.50, 26.50]) {
    renderNoiseSweep(left, right, t - 0.12, 0.28, 520, 1850, 0.18, -0.35, 0.35, rng);
  }

  // 4. Tactile UI cursor taps
  renderUiTap(left, right, 10.00, 0.24, 1.0);  // Tandai Semua Hadir
  renderUiTap(left, right, 11.50, 0.20, 1.12); // Dimas -> Izin
  renderUiTap(left, right, 12.10, 0.24, 0.94); // Simpan Presensi
  renderUiTap(left, right, 16.30, 0.24, 1.04); // Setujui Izin
  renderUiTap(left, right, 18.60, 0.22, 1.08); // Konfirmasi Baca
  renderUiTap(left, right, 22.20, 0.25, 0.96); // Verifikasi Lunas

  // 5. Domino cascade (4 student rows turning Mint Hadir)
  const cascadeFreqs = [1046.5, 1174.7, 1318.5, 1568.0]; // C6, D6, E6, G6
  cascadeFreqs.forEach((f, idx) => {
    renderSineBlip(left, right, 10.12 + idx * 0.08, f, f * 1.03, 0.05, 0.11, (idx - 1.5) * 0.18);
  });

  // 6. Success chimes & stamps
  renderChime(left, right, 12.60, 76, 83, 0.16); // Wali Murid sync card
  renderChime(left, right, 16.55, 74, 81, 0.15); // Izin Disetujui
  renderChime(left, right, 18.85, 76, 84, 0.15); // Sudah Dibaca
  renderChime(left, right, 22.75, 79, 84, 0.20); // Kuitansi Lunas pop
  renderChime(left, right, 28.10, 72, 84, 0.20); // Gratis Rp 0 stamp pop

  // Master fade-in/fade-out + warm soft-limiter
  const fadeInSamples = Math.floor(0.015 * SAMPLE_RATE);
  const fadeOutStart = Math.floor(33.05 * SAMPLE_RATE);

  const pcm = Buffer.alloc(44 + NUM_SAMPLES * 4);
  // RIFF WAVE header
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + NUM_SAMPLES * 4, 4);
  pcm.write('WAVE', 8);
  pcm.write('fmt ', 12);
  pcm.writeUInt32LE(16, 16); // PCM chunk size
  pcm.writeUInt16LE(1, 20);  // PCM format
  pcm.writeUInt16LE(2, 22);  // Stereo
  pcm.writeUInt32LE(SAMPLE_RATE, 24);
  pcm.writeUInt32LE(SAMPLE_RATE * 4, 28);
  pcm.writeUInt16LE(4, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(NUM_SAMPLES * 4, 40);

  for (let i = 0; i < NUM_SAMPLES; i++) {
    let gain = 1.0;
    if (i < fadeInSamples) {
      gain = i / fadeInSamples;
    } else if (i >= fadeOutStart) {
      gain = 1 - smoothstep(fadeOutStart, NUM_SAMPLES - 1, i);
    }
    const l = Math.tanh(left[i] * gain * 1.15) * 0.86;
    const r = Math.tanh(right[i] * gain * 1.15) * 0.86;
    const lInt = Math.max(-32767, Math.min(32767, Math.round(l * 32767)));
    const rInt = Math.max(-32767, Math.min(32767, Math.round(r * 32767)));
    const offset = 44 + i * 4;
    pcm.writeInt16LE(lInt, offset);
    pcm.writeInt16LE(rInt, offset + 2);
  }

  fs.mkdirSync(path.dirname(outputWavPath), { recursive: true });
  fs.writeFileSync(outputWavPath, pcm);
  return outputWavPath;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = path.resolve(process.cwd(), 'apps/promo/out/soundtrack.wav');
  generateAudio(out);
  console.log('Generated audio:', out);
}
