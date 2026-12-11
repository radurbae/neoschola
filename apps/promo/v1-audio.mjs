import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'out/v1.0.0');
const TTS_DIR = path.join(OUT_DIR, 'tts');

export const SAMPLE_RATE = 48000;
const TWO_PI = Math.PI * 2;
const FALLBACK_EDGE_VOICE = 'id-ID-GadisNeural';
const FALLBACK_EDGE_RATE = '+12%';
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'aGHrzybsaZ2bWleVabvo'; // Zephlyn (generated id)
const ELEVENLABS_MODEL_ID = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';

function getElevenLabsApiKey() {
  if (process.env.ELEVENLABS_API_KEY?.trim()) {
    return process.env.ELEVENLABS_API_KEY.trim();
  }
  const keyFile = process.env.ELEVENLABS_API_KEY_FILE?.trim();
  if (keyFile && fs.existsSync(keyFile)) {
    return fs.readFileSync(keyFile, 'utf8').trim();
  }
  return '';
}

export const SCENES = [
  {
    id: 'hook',
    badge: 'REALITA DI SEKOLAH',
    headline: 'Absen Kertas?\nEdaran Tenggelam?',
    subline: 'Saatnya tinggalkan rekap manual yang bikin guru & TU lembur.',
    caption: 'Absen kertas, edaran tenggelam di grup WA, dan rekap SPP bikin staf TU lembur?',
    tts: 'Absen kertas, edaran tenggelam di grup WA, dan rekap SPP bikin staf TU lembur?',
    theme: 'obsidian',
    screenshot: null,
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'reveal',
    badge: 'RILIS TERBARU · v1.0.0',
    headline: 'Kenalkan\nNeoSchola v1.0',
    subline: 'Satu portal web sekolah untuk Guru, TU & Wali Murid. Tanpa instal aplikasi.',
    caption: 'Kenalkan NeoSchola versi 1.0 — satu portal web sekolah untuk guru, TU, dan wali murid tanpa instal aplikasi.',
    tts: 'Kenalkan NeoSchola versi satu titik nol. Satu portal web sekolah untuk guru, TU, dan wali murid, tanpa instal aplikasi.',
    theme: 'cream',
    screenshot: '01-wali-beranda.png',
    deviceType: 'phone',
    floatingPills: ['Tanpa Instal App', 'Web & PWA', 'Multi-Anak'],
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'attendance',
    badge: 'PRESENSI REAL-TIME',
    headline: 'Kalender Hadir &\nPresensi per Jam',
    subline: 'Guru isi per jam pelajaran WIB. Wali cek kalender bulanan & ajukan izin 1 klik.',
    caption: 'Guru isi presensi per jam pelajaran. Wali murid pantau kalender bulanan lengkap dengan rincian mapel & izin cepat.',
    tts: 'Guru isi presensi per jam pelajaran. Wali murid langsung pantau kalender bulanan, lengkap dengan rincian mapel dan izin cepat.',
    theme: 'mint',
    screenshot: '02-wali-presensi-kalender.png',
    secondaryScreenshot: '07-guru-presensi.png',
    deviceType: 'dual',
    floatingPills: ['Per Jam WIB', 'Kalender Interaktif', 'Izin 1 Klik'],
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'announcements',
    badge: 'EDARAN & KOMUNIKASI',
    headline: 'Edaran Resmi +\nStatus Terbaca',
    subline: 'Pantau langsung siapa wali murid yang sudah membaca, tanpa tertimbun chat grup.',
    caption: 'Kirim edaran resmi dan pantau siapa wali murid yang sudah membaca, tanpa tertimbun chat grup.',
    tts: 'Kirim edaran resmi dan pantau siapa wali murid yang sudah membaca, tanpa tertimbun chat grup.',
    theme: 'obsidian',
    screenshot: '08-guru-pengumuman.png',
    secondaryScreenshot: '04-wali-edaran.png',
    deviceType: 'tablet-phone',
    floatingPills: ['Read Receipts', 'Pesan 1-on-1', 'Anti Tenggelam'],
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'academic',
    badge: 'AKADEMIK & EXCEL',
    headline: 'Nilai, Rapor PDF\n& Impor Excel',
    subline: 'Input UH/UTS/UAS, cetak rapor PDF, impor siswa & ekspor rekap .xlsx sekali klik.',
    caption: 'Kelola nilai, unduh rapor PDF, sampai impor siswa dan ekspor rekap Excel sekali klik.',
    tts: 'Kelola nilai, unduh rapor PDF, sampai impor siswa dan ekspor rekap Excel sekali klik.',
    theme: 'butter',
    screenshot: '09-guru-akademik-rapor.png',
    secondaryScreenshot: '03-wali-akademik.png',
    deviceType: 'tablet-phone',
    floatingPills: ['Rapor PDF', 'Impor .xlsx', 'Rekap Instan'],
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'finance',
    badge: 'KEUANGAN TRANSPARAN',
    headline: 'Tagihan & Kuitansi\nSPP Digital',
    subline: 'Status pembayaran rapi untuk orang tua, rekap bulanan otomatis untuk Tata Usaha.',
    caption: 'Tagihan dan kuitansi SPP tersimpan rapi secara digital, transparan untuk sekolah dan orang tua.',
    tts: 'Tagihan dan kuitansi SPP tersimpan rapi secara digital, transparan untuk sekolah dan orang tua.',
    theme: 'iceBlue',
    screenshot: '05-wali-spp.png',
    secondaryScreenshot: '10-admin-spp-excel.png',
    deviceType: 'dual',
    floatingPills: ['Kuitansi Digital', 'Ekspor SPP .xlsx', 'Status Real-Time'],
    padBefore: 0.25,
    padAfter: 0.35,
  },
  {
    id: 'cta',
    badge: 'PROGRAM PILOT 1 BULAN',
    headline: 'Uji Coba Gratis\nRp 0 di Sekolah Anda',
    subline: 'Khusus 1–3 sekolah perintis · Termasuk bantuan input data awal & pendampingan.',
    caption: 'Coba gratis lewat Program Pilot 1 bulan Rp 0. Kunjungi neoschola.floc.site sekarang!',
    tts: 'Coba gratis lewat Program Pilot satu bulan tanpa biaya. Kunjungi neoschola titik floc titik site sekarang.',
    theme: 'obsidian-finale',
    screenshot: null,
    floatingPills: ['neoschola.floc.site', 'WA +62 857-9170-2218'],
    padBefore: 0.25,
    padAfter: 1.15,
  },
];

async function synthesizeWithElevenLabs(scene, apiKey, outMp3) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ELEVENLABS_VOICE_ID)}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: scene.tts,
      model_id: ELEVENLABS_MODEL_ID,
      voice_settings: {
        stability: 0.48,
        similarity_boost: 0.78,
        style: 0.25,
        use_speaker_boost: true,
        speed: 1.06,
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }
  const arrBuf = await res.arrayBuffer();
  fs.writeFileSync(outMp3, Buffer.from(arrBuf));
}

async function synthesizeSegment(scene, elevenApiKey) {
  fs.mkdirSync(TTS_DIR, { recursive: true });
  const rawMp3 = path.join(TTS_DIR, `${scene.id}_raw.mp3`);
  const cleanWav = path.join(TTS_DIR, `${scene.id}.wav`);

  if (elevenApiKey) {
    await synthesizeWithElevenLabs(scene, elevenApiKey, rawMp3);
  } else {
    try {
      execFileSync(
        'uvx',
        [
          '--from',
          'edge-tts',
          'edge-tts',
          '--voice',
          FALLBACK_EDGE_VOICE,
          `--rate=${FALLBACK_EDGE_RATE}`,
          '--text',
          scene.tts,
          '--write-media',
          rawMp3,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'], timeout: 45000 }
      );
    } catch (err) {
      console.warn(`edge-tts failed for ${scene.id}, falling back to macOS Damayanti:`, err.message);
      const aiff = path.join(TTS_DIR, `${scene.id}_raw.aiff`);
      execFileSync('say', ['-v', 'Damayanti', '-r', '185', '-o', aiff, scene.tts]);
      execFileSync('ffmpeg', ['-y', '-i', aiff, rawMp3], { stdio: 'ignore' });
    }
  }

  // Trim leading/trailing silence, normalize speech loudness cleanly, convert to 48kHz stereo PCM16 WAV
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      rawMp3,
      '-af',
      'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_duration=0.04:start_threshold=-42dB,areverse,loudnorm=I=-15:TP=-1.5:LRA=7',
      '-ar',
      String(SAMPLE_RATE),
      '-ac',
      '2',
      '-c:a',
      'pcm_s16le',
      cleanWav,
    ],
    { stdio: 'ignore' }
  );

  const wavBuf = fs.readFileSync(cleanWav);
  const pcm = parseWavPcm16Stereo(wavBuf);
  const durationSec = pcm.left.length / SAMPLE_RATE;
  return { wavPath: cleanWav, pcm, durationSec };
}

function parseWavPcm16Stereo(buf) {
  let offset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'data') {
      dataOffset = offset + 8;
      dataSize = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataOffset < 0) throw new Error('Invalid WAV: missing data chunk');
  const frames = Math.floor(dataSize / 4);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = buf.readInt16LE(dataOffset + i * 4) / 32768;
    right[i] = buf.readInt16LE(dataOffset + i * 4 + 2) / 32768;
  }
  return { left, right };
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function addStereo(left, right, idx, val, pan = 0) {
  if (idx < 0 || idx >= left.length) return;
  const angle = (Math.max(-1, Math.min(1, pan)) + 1) * 0.25 * Math.PI;
  left[idx] += val * Math.cos(angle);
  right[idx] += val * Math.sin(angle);
}

function renderPluck(left, right, startSec, durSec, midi, amp, pan = 0) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const atk = Math.floor(0.01 * SAMPLE_RATE);
  const rel = Math.floor(0.14 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= left.length) break;
    const t = i / SAMPLE_RATE;
    let env = 1;
    if (i < atk) env = i / atk;
    else if (i > len - rel) env = Math.max(0, (len - i) / rel);
    const decay = Math.exp(-t * 2.4);
    const val =
      (Math.sin(TWO_PI * freq * t) +
        0.28 * Math.sin(TWO_PI * freq * 2 * t) +
        0.09 * Math.sin(TWO_PI * freq * 3 * t)) *
      env *
      decay *
      amp;
    addStereo(left, right, idx, val, pan);
  }
}

function renderWarmPad(left, right, startSec, durSec, midis, amp) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const atk = Math.floor(0.35 * SAMPLE_RATE);
  const rel = Math.floor(0.45 * SAMPLE_RATE);
  const freqs = midis.map(midiToFreq);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= left.length) break;
    const t = i / SAMPLE_RATE;
    let env = 1;
    if (i < atk) env = i / atk;
    else if (i > len - rel) env = Math.max(0, (len - i) / rel);
    let s = 0;
    for (let k = 0; k < freqs.length; k++) {
      s += Math.sin(TWO_PI * freqs[k] * t) * 0.7 + Math.sin(TWO_PI * freqs[k] * 2 * t) * 0.12;
    }
    const val = (s / freqs.length) * env * amp;
    addStereo(left, right, idx, val, 0);
  }
}

function renderSoftKick(left, right, startSec, amp = 0.28) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.16 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx >= left.length) break;
    const t = i / SAMPLE_RATE;
    const freq = 46 + 78 * Math.exp(-t * 36);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = (i < 30 ? i / 30 : 1) * Math.exp(-t * 17);
    addStereo(left, right, idx, Math.sin(phase) * env * amp, 0);
  }
}

function renderTransitionChime(left, right, startSec, amp = 0.16) {
  renderPluck(left, right, startSec, 0.35, 76, amp, -0.25);
  renderPluck(left, right, startSec + 0.06, 0.42, 83, amp * 0.85, 0.25);
}

function writeWavStereo(outPath, left, right) {
  const numFrames = left.length;
  const dataBytes = numFrames * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i] * 0.96)));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i] * 0.96)));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
  }
  fs.writeFileSync(outPath, buf);
}

export async function buildAudioAndTimeline() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const elevenApiKey = getElevenLabsApiKey();
  const providerLabel = elevenApiKey
    ? `ElevenLabs (${ELEVENLABS_VOICE_ID} / ${ELEVENLABS_MODEL_ID})`
    : `EdgeTTS (${FALLBACK_EDGE_VOICE})`;
  const segments = [];
  let cursor = 0;

  for (const scene of SCENES) {
    console.log(`Synthesizing [${providerLabel}]: ${scene.id}...`);
    const { pcm, durationSec } = await synthesizeSegment(scene, elevenApiKey);
    const startSec = cursor;
    const ttsStartSec = startSec + scene.padBefore;
    const ttsEndSec = ttsStartSec + durationSec;
    const endSec = ttsEndSec + scene.padAfter;
    segments.push({
      ...scene,
      startSec: Number(startSec.toFixed(3)),
      ttsStartSec: Number(ttsStartSec.toFixed(3)),
      ttsEndSec: Number(ttsEndSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      durationSec: Number((endSec - startSec).toFixed(3)),
      pcm,
    });
    cursor = endSec;
  }

  const totalDurationSec = Number(cursor.toFixed(3));
  const totalSamples = Math.ceil(totalDurationSec * SAMPLE_RATE);

  // 1. Synthesize upbeat modern keynote background music bed
  const bgL = new Float32Array(totalSamples);
  const bgR = new Float32Array(totalSamples);
  const BPM = 116;
  const beat = 60 / BPM;
  const bar = beat * 4;
  // Uplifting I - V - vi - IV in C major (C, G, Am, F)
  const chords = [
    [48, 55, 60, 64], // C
    [43, 55, 59, 62], // G
    [45, 52, 57, 60], // Am
    [41, 53, 57, 60], // F
  ];
  const arpPatterns = [
    [60, 64, 67, 72, 67, 64, 67, 72],
    [59, 62, 67, 71, 67, 62, 67, 71],
    [60, 64, 69, 72, 69, 64, 69, 72],
    [60, 65, 69, 72, 69, 65, 69, 72],
  ];

  const totalBars = Math.ceil(totalDurationSec / bar);
  for (let b = 0; b < totalBars; b++) {
    const tBar = b * bar;
    const chord = chords[b % chords.length];
    const arp = arpPatterns[b % arpPatterns.length];
    renderWarmPad(bgL, bgR, tBar, bar + 0.2, chord, 0.14);

    for (let step = 0; step < 8; step++) {
      const tStep = tBar + step * (beat / 2);
      if (tStep >= totalDurationSec - 0.6) break;
      const pan = step % 2 === 0 ? -0.35 : 0.35;
      renderPluck(bgL, bgR, tStep, 0.36, arp[step], 0.085, pan);
    }

    for (let k = 0; k < 4; k++) {
      const tBeat = tBar + k * beat;
      if (tBeat >= totalDurationSec - 0.8) break;
      if (k === 0 || k === 2) {
        renderSoftKick(bgL, bgR, tBeat, 0.22);
      }
    }
  }

  // Subtle bright chime at every scene transition (except scene 0)
  for (let i = 1; i < segments.length; i++) {
    renderTransitionChime(bgL, bgR, segments[i].startSec, 0.15);
  }

  // 2. Build voice track & smooth sidechain ducking envelope
  const voL = new Float32Array(totalSamples);
  const voR = new Float32Array(totalSamples);
  const speakingMask = new Uint8Array(totalSamples);

  for (const seg of segments) {
    const startIdx = Math.floor(seg.ttsStartSec * SAMPLE_RATE);
    for (let i = 0; i < seg.pcm.left.length; i++) {
      const idx = startIdx + i;
      if (idx >= totalSamples) break;
      voL[idx] += seg.pcm.left[i] * 1.05;
      voR[idx] += seg.pcm.right[i] * 1.05;
      speakingMask[idx] = 1;
    }
  }

  // Smooth attack/release ducking gain on music bed
  const outL = new Float32Array(totalSamples);
  const outR = new Float32Array(totalSamples);
  let duckGain = 0.68;
  const atkCoeff = 1 - Math.exp(-1 / (0.08 * SAMPLE_RATE));
  const relCoeff = 1 - Math.exp(-1 / (0.28 * SAMPLE_RATE));
  const fadeOutSamples = Math.floor(0.9 * SAMPLE_RATE);

  for (let i = 0; i < totalSamples; i++) {
    const target = speakingMask[i] ? 0.24 : 0.65;
    duckGain += (target - duckGain) * (target < duckGain ? atkCoeff : relCoeff);
    let endFade = 1;
    if (i > totalSamples - fadeOutSamples) {
      endFade = Math.max(0, (totalSamples - i) / fadeOutSamples);
    }
    outL[i] = bgL[i] * duckGain * endFade + voL[i];
    outR[i] = bgR[i] * duckGain * endFade + voR[i];
  }

  const wavPath = path.join(OUT_DIR, 'soundtrack-v1.wav');
  writeWavStereo(wavPath, outL, outR);

  const timeline = {
    version: '1.0.0',
    voice: providerLabel,
    totalDurationSec,
    scenes: segments.map(({ pcm, ...meta }) => meta),
  };
  const timelinePath = path.join(OUT_DIR, 'timeline.json');
  fs.writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));
  console.log(`Audio + timeline ready (${totalDurationSec}s, ${providerLabel}) -> ${wavPath}`);
  return { wavPath, timelinePath, timeline };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildAudioAndTimeline().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
