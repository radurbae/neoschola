import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 48000;
const DURATION_SEC = 30.0;
const NUM_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);
const TWO_PI = Math.PI * 2;
const BPM = 128;
const BEAT = 60 / BPM; // 0.46875s
const BAR = BEAT * 4;  // 1.875s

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

function createRng(seed = 20261126) {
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
 * Crisp dry woodblock / tactile pulse for Apple "Don't Blink" staccato typography.
 */
function renderWoodblockClick(left, right, startTime, freq, amp, pan = 0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.065 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const env = (i < 24 ? i / 24 : 1) * Math.exp(-t * 95);
    const val =
      (Math.sin(TWO_PI * freq * t) + 0.35 * Math.sin(TWO_PI * freq * 2.41 * t)) *
      env *
      amp;
    addStereoSample(left, right, idx, val, pan);
  }
}

/**
 * Tight sub-thump for strong beat anchors in intro & finale stamp.
 */
function renderSubThump(left, right, startTime, amp = 0.42) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.18 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const freq = 42 + 88 * Math.exp(-t * 34);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < 36 ? i / 36 : 1) * Math.exp(-t * 16);
    const click = Math.exp(-t * 210) * 0.25;
    addStereoSample(left, right, idx, (Math.sin(phase) + click) * env * amp, 0);
  }
}

/**
 * Crisp rhythmic Rhodes / synth pluck for upbeat Apple Keynote groove.
 */
function renderKeynotePluck(left, right, startTime, duration, midi, amp, pan = 0, brightness = 1.0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(0.008 * SAMPLE_RATE);
  const release = Math.floor(0.12 * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (i < attack) env = i / attack;
    else if (i > len - release) env = Math.max(0, (len - i) / release);

    const decay = Math.exp(-t * 2.2);
    const bite = Math.exp(-t * 18.0) * 0.32 * brightness;
    const val =
      (Math.sin(TWO_PI * freq * t) +
        0.32 * brightness * Math.sin(TWO_PI * freq * 2 * t) +
        0.12 * brightness * Math.sin(TWO_PI * freq * 3 * t) +
        bite * Math.sin(TWO_PI * freq * 4 * t)) *
      env *
      decay *
      amp;
    addStereoSample(left, right, idx, val, pan);
  }
}

/**
 * Sparkling high kalimba/marimba pluck.
 */
function renderMarimbaSpark(left, right, startTime, midi, amp, pan = 0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.38 * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const env = (i < 120 ? i / 120 : 1) * Math.exp(-t * 10.5);
    const overtone = Math.sin(TWO_PI * freq * 3.99 * t) * Math.exp(-t * 36) * 0.28;
    addStereoSample(left, right, idx, (Math.sin(TWO_PI * freq * t) + overtone) * env * amp, pan);
  }
}

/**
 * Tight warm sub-bass.
 */
function renderSubBass(left, right, startTime, duration, midi, amp) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(duration * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attack = Math.floor(0.012 * SAMPLE_RATE);
  const release = Math.floor(0.08 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (i < attack) env = i / attack;
    else if (i > len - release) env = Math.max(0, (len - i) / release);
    const decay = Math.exp(-t * 1.4);
    const val = (Math.sin(TWO_PI * freq * t) + 0.22 * Math.sin(TWO_PI * freq * 2 * t)) * env * decay * amp;
    addStereoSample(left, right, idx, val, 0);
  }
}

/**
 * Tight 128 BPM kick (115Hz -> 45Hz).
 */
function renderKick(left, right, startTime, amp) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.13 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const freq = 45 + 70 * Math.exp(-t * 38);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * 24) * (i < 36 ? i / 36 : 1);
    const click = Math.exp(-t * 190) * 0.26;
    addStereoSample(left, right, idx, (Math.sin(phase) + click) * env * amp, 0);
  }
}

/**
 * Crisp finger snap / rimshot.
 */
function renderSnap(left, right, startTime, amp, rng, pan = 0.04) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.08 * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const body = Math.sin(TWO_PI * 220 * t) * Math.exp(-t * 48) * 0.45;
    const raw = rng() * 2 - 1;
    lp = lp * 0.35 + raw * 0.65;
    const hp = raw - lp;
    const snap = hp * Math.exp(-t * 62) * 0.85;
    addStereoSample(left, right, idx, (body + snap) * amp, pan);
  }
}

/**
 * Silky 16th shaker / closed hi-hat.
 */
function renderHiHat(left, right, startTime, amp, pan, rng) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.038 * SAMPLE_RATE);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const n = rng() * 2 - 1;
    const hp = n - prev * 0.88;
    prev = n;
    const env = (i < 40 ? i / 40 : 1) * Math.exp(-t * 95);
    addStereoSample(left, right, idx, hp * env * amp, pan);
  }
}

/**
 * Bandpass-filtered stereo noise sweep (breaths, transitions, Wallet slide-out).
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
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.25;

    const fc = fStart * Math.pow(fEnd / fStart, p);
    const f = Math.min(0.85, 2 * Math.sin((Math.PI * fc) / SAMPLE_RATE));
    const hp = pink - y2 - 0.35 * y1;
    y1 += f * hp;
    y2 += f * y1;

    const env = Math.sin(Math.PI * p) * Math.pow(p < 0.8 ? 1 : (1 - p) / 0.2, 0.7);
    const pan = panStart + (panEnd - panStart) * p;
    addStereoSample(left, right, idx, y1 * env * amp, pan);
  }
}

/**
 * Tactile UI tap click.
 */
function renderUiTap(left, right, startTime, amp = 0.30, pitch = 1.0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(0.04 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i / SAMPLE_RATE;
    const freq = 1350 * pitch * Math.exp(-t * 45) + 340;
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < 28 ? i / 28 : 1) * Math.exp(-t * 115);
    addStereoSample(left, right, idx, Math.sin(phase) * env * amp, 0);
  }
}

function renderSineBlip(left, right, startTime, fStart, fEnd, durSec, amp, pan = 0) {
  const startIdx = Math.floor(startTime * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= NUM_SAMPLES) break;
    const p = i / len;
    const freq = fStart + (fEnd - fStart) * p;
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < 96 ? i / 96 : 1) * Math.pow(1 - p, 1.7);
    addStereoSample(left, right, idx, (Math.sin(phase) + 0.16 * Math.sin(phase * 2)) * env * amp, pan);
  }
}

function renderChime(left, right, startTime, midiNotes, amp = 0.22) {
  midiNotes.forEach((m, i) => {
    renderMarimbaSpark(left, right, startTime + i * 0.065, m, amp * (1 + i * 0.06), (i - 0.5) * 0.22);
  });
}

export function generateAppleAudio(outputWavPath) {
  const left = new Float32Array(NUM_SAMPLES);
  const right = new Float32Array(NUM_SAMPLES);
  const rng = createRng(20261126);

  // 1. Sequence 1: "Don't Blink" Staccato Intro (0.00s - 4.22s, exact 128 BPM beats)
  const introBeats = 9; // 0 .. 8 (0.00s to 3.75s)
  for (let b = 0; b < introBeats; b++) {
    const t = b * BEAT;
    if (b % 2 === 0) {
      renderSubThump(left, right, t, 0.36);
      renderWoodblockClick(left, right, t, 880 + b * 40, 0.22, -0.15);
    } else {
      renderSnap(left, right, t, 0.24, rng, 0.18);
      renderWoodblockClick(left, right, t, 1180 + b * 35, 0.18, 0.18);
    }
  }
  // Dramatic breath riser into drop (4.22s -> 4.6875s)
  renderNoiseSweep(left, right, 4.18, 0.50, 380, 3600, 0.42, -0.25, 0.25, rng);

  // Drop impact at 4.6875s (Beat 10 = Bar 2.5 -> Brand Reveal)
  const DROP_T = 10 * BEAT; // 4.6875s
  renderSubThump(left, right, DROP_T, 0.48);
  renderChime(left, right, DROP_T, [72, 79, 84], 0.24); // C5 -> G5 -> C6

  // 2. Main Apple Keynote Groove (4.6875s - 28.5s)
  // Cmaj9 -> Am9 -> Fmaj7 -> G6
  const CHORDS = [
    { root: 36, notes: [60, 64, 67, 71, 74] }, // Cmaj9
    { root: 45, notes: [57, 60, 64, 67, 71] }, // Am9
    { root: 41, notes: [60, 64, 65, 69] },     // Fmaj7
    { root: 43, notes: [62, 64, 67, 71] },     // G6
  ];

  // Groove starts at DROP_T (4.6875s) in 1-bar blocks (4 beats each)
  for (let seg = 0; seg < 14; seg++) {
    const segStart = DROP_T + seg * BAR;
    if (segStart >= DURATION_SEC - 0.5) break;

    const isFinaleSustain = seg >= 12; // >= 27.1875s (resolved finale)
    const chord = isFinaleSustain ? CHORDS[0] : CHORDS[seg % CHORDS.length];
    const chordAmp = isFinaleSustain ? 0.13 : 0.155;

    if (isFinaleSustain) {
      if (seg === 12) {
        chord.notes.forEach((m, idx) => {
          renderKeynotePluck(left, right, segStart, 2.75, m, chordAmp * 0.9, (idx - 2) * 0.16, 0.85);
        });
        renderSubBass(left, right, segStart, 2.6, chord.root, 0.25);
      }
      continue;
    }

    // Crisp Apple-keynote rhythmic syncopated chord hits (beats 0, 0.75, 1.5, 2.75, 3.5)
    const hitPattern = [
      { beatOff: 0.0, dur: 0.45, scale: 1.0 },
      { beatOff: 0.75, dur: 0.34, scale: 0.78 },
      { beatOff: 1.5, dur: 0.40, scale: 0.88 },
      { beatOff: 2.5, dur: 0.34, scale: 0.72 },
      { beatOff: 3.25, dur: 0.32, scale: 0.68 },
    ];
    for (const h of hitPattern) {
      const t = segStart + h.beatOff * BEAT;
      if (t >= 25.2) continue;
      chord.notes.forEach((m, idx) => {
        renderKeynotePluck(
          left,
          right,
          t,
          h.dur,
          m,
          chordAmp * h.scale,
          (idx - 2) * 0.14,
          1.0
        );
      });
    }

    // Driving warm sub-bass on root
    if (segStart < 25.3) {
      renderSubBass(left, right, segStart, 0.85, chord.root, 0.28);
      renderSubBass(left, right, segStart + 2.0 * BEAT, 0.75, chord.root, 0.24);
      renderSubBass(left, right, segStart + 3.5 * BEAT, 0.22, chord.root + 7, 0.16);
    }

    // Sparkling 8th-note high kalimba arpeggio (4.6875s - 25.3125s)
    if (segStart < 25.3125) {
      const arpPattern = [0, 2, 1, 3, 2, 4, 3, 1];
      arpPattern.forEach((nIdx, step) => {
        const t = segStart + step * 0.5 * BEAT;
        if (t >= 25.3) return;
        const midi = chord.notes[nIdx % chord.notes.length] + 12;
        renderMarimbaSpark(left, right, t, midi, 0.072, step % 2 === 0 ? -0.32 : 0.32);
      });
    }

    // Drums: 4-on-the-floor tight kick, crisp snaps on 2 & 4, silky 16th hats
    if (segStart < 25.3) {
      for (let b = 0; b < 4; b++) {
        const bt = segStart + b * BEAT;
        if (bt >= 25.25) continue;
        renderKick(left, right, bt, 0.36);
        if (b === 1 || b === 3) {
          renderSnap(left, right, bt, 0.22, rng, 0.06);
        }
        for (let sub = 0; sub < 4; sub++) {
          const st = bt + sub * (BEAT / 4);
          if (st >= 25.25) continue;
          const amp = sub === 2 ? 0.068 : sub === 0 ? 0.032 : 0.044;
          renderHiHat(left, right, st, amp, sub % 2 === 0 ? -0.35 : 0.35, rng);
        }
      }
    }
  }

  // 3. Exact Frame-Synced Tactile SFX
  // 3D Phone rise swoosh (Seq 2)
  renderNoiseSweep(left, right, 6.50, 0.36, 420, 1900, 0.22, -0.3, 0.3, rng);

  // Sequence transitions
  for (const t of [8.44, 13.125, 17.8125, 22.03125, 25.3125]) {
    renderNoiseSweep(left, right, t - 0.10, 0.24, 520, 2200, 0.24, -0.35, 0.35, rng);
  }

  // Seq 3: Presensi massal & domino cascade
  renderUiTap(left, right, 9.38, 0.34, 1.0);
  [1046.5, 1174.7, 1318.5, 1568.0].forEach((f, idx) => {
    renderSineBlip(left, right, 9.60 + idx * 0.12, f, f * 1.03, 0.055, 0.16, (idx - 1.5) * 0.18);
  });
  renderUiTap(left, right, 10.55, 0.28, 1.15);
  renderChime(left, right, 11.25, [76, 83], 0.22);

  // Seq 4: Izin disetujui + Edaran 28/28
  renderUiTap(left, right, 14.35, 0.28, 1.04);
  renderChime(left, right, 14.53, [74, 81], 0.22);
  renderUiTap(left, right, 16.25, 0.28, 1.08);
  renderChime(left, right, 16.40, [76, 84], 0.22);

  // Seq 5: Verifikasi Lunas + Apple Wallet Slide-out
  renderUiTap(left, right, 18.75, 0.36, 0.94);
  renderNoiseSweep(left, right, 19.16, 0.28, 800, 3200, 0.24, 0, 0, rng);
  renderChime(left, right, 19.22, [79, 86, 91], 0.23);

  // Seq 6: 6 rapid-fire Apple Bento tile snap clicks (0.12s apart)
  for (let i = 0; i < 6; i++) {
    const t = 22.03 + i * 0.12;
    renderWoodblockClick(left, right, t, 980 + i * 95, 0.22, ((i % 2 === 0 ? -1 : 1) * 0.25));
  }

  // Seq 7: Grand GRATIS · Rp 0 stamp impact at 26.72s
  renderSubThump(left, right, 26.72, 0.48);
  renderChime(left, right, 26.74, [72, 76, 79, 84], 0.24);

  // 4. Mastering: Energetic normalization + clean soft-limiter (no clipping)
  const fadeInSamples = Math.floor(0.012 * SAMPLE_RATE);
  const fadeOutStart = Math.floor(29.05 * SAMPLE_RATE);

  const pcm = Buffer.alloc(44 + NUM_SAMPLES * 4);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + NUM_SAMPLES * 4, 4);
  pcm.write('WAVE', 8);
  pcm.write('fmt ', 12);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(2, 22);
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
    const l = Math.tanh(left[i] * gain * 1.48) * 0.90;
    const r = Math.tanh(right[i] * gain * 1.48) * 0.90;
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
  const out = path.resolve(process.cwd(), 'apps/promo/out/soundtrack-apple.wav');
  generateAppleAudio(out);
  console.log('Generated Apple Keynote audio:', out);
}
