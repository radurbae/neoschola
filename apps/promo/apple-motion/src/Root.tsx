import React from 'react';
import {Composition} from 'remotion';
import {Recap, recapDuration, type Card, type RecapProps} from './apple-motion';

/**
 * NeoSchola v1.0.0 — Apple-Motion Live Interactive Product Recap (No Voiceover, Crisp Apple SFX + 120 BPM Bed)
 * Beats before logo: 8 + (3+5) + (3+6+3+5+3+5+3+4) + (4+4) + (2+2+2+2) = 64 beats.
 * Closing logo starts on beat 64 (frame 960 @ 30fps) = exact closing hit of synth_audio.py (--bars 16).
 * Total duration: (64 + 8) * 15 + 45 tail = 1125 frames (37.50 s).
 */
const cards: Card[] = [
  // Intro (beats 0-7 = 4.0s): open on motion + crisp UI taps
  {
    beats: 8,
    bg: 'offWhite',
    device: {
      x: 31,
      everyBeats: 2,
      tapSfx: true,
      cards: [
        {title: 'NeoSchola v1.0', subtitle: 'Portal Web Sekolah', icon: '✦'},
        {title: 'Raka · Kelas 4A', subtitle: 'Hadir 06:48 WIB', icon: '✓'},
        {title: 'Izin Disetujui', subtitle: 'Masuk absen otomatis', icon: '▦'},
      ],
    },
    lines: ['Satu portal.', 'Tiga peran.'],
    x: 57,
    align: 'left',
    size: 'headline',
    entry: 'slideUpMask',
    typeBeats: 6.5,
  },

  // Build (beats 8-15 = 4.0s): Presensi per Jam WIB — Live "Semua Hadir" tap cascade!
  {
    beats: 3,
    bg: 'white',
    icon: {glyph: '▦', from: '#30d158', to: '#00a86b'},
    lines: ['Presensi per Jam'],
    entry: 'fade',
    size: 'title',
    sfx: 'swish',
  },
  {
    beats: 5,
    bg: 'offWhite',
    sceneId: 'teacherAttendance',
    move: 'push',
    extraSfx: [
      {name: 'click', atBeat: 1.33, volume: 1.0},
      {name: 'click', atBeat: 1.85, volume: 0.65},
      {name: 'swish', atBeat: 3.1, volume: 0.85},
    ],
  },

  // Main (beats 16-47 = 16.0s): whip on the downbeat into live Guardian Calendar + Read Receipts + Academic/Excel + SPP Flip
  {
    beats: 3,
    bg: 'white',
    icon: {glyph: '◷', from: '#64d2ff', to: '#0a84ff'},
    lines: ['Kalender Wali'],
    entry: 'fade',
    size: 'title',
    transition: 'whip',
  },
  {
    beats: 6,
    bg: 'black',
    sceneId: 'guardianCalendar',
    lines: ['Pantau bulanan.', 'Izin 1 klik.'],
    x: 57,
    align: 'left',
    size: 'headline',
    entry: 'slideUpMask',
    typeBeats: 5.2,
    move: 'static',
    extraSfx: [
      {name: 'click', atBeat: 0.4, volume: 0.85},
      {name: 'click', atBeat: 2.55, volume: 1.0},
    ],
  },
  {
    beats: 3,
    bg: 'white',
    icon: {glyph: '✦', from: '#ff9f0a', to: '#ff375f'},
    lines: ['Edaran Terbaca'],
    entry: 'fade',
    size: 'title',
    sfx: 'swish',
  },
  {
    beats: 5,
    bg: 'black',
    sceneId: 'announcementReceipts',
    move: 'pull',
    extraSfx: [
      {name: 'click', atBeat: 0.7, volume: 0.7},
      {name: 'click', atBeat: 1.4, volume: 0.7},
      {name: 'click', atBeat: 2.1, volume: 0.7},
      {name: 'click', atBeat: 2.8, volume: 0.85},
    ],
  },
  {
    beats: 3,
    bg: 'white',
    spec: {value: '100%', label: 'tanpa instal aplikasi', gradient: ['#0a84ff', '#5e5ce6']},
    sfx: 'click',
  },
  {
    beats: 5,
    bg: 'offWhite',
    sceneId: 'academicReport',
    move: 'push',
    transition: 'whip',
    extraSfx: [
      {name: 'click', atBeat: 1.9, volume: 0.85},
      {name: 'swish', atBeat: 2.4, volume: 0.9},
    ],
  },
  {
    beats: 3,
    bg: 'white',
    icon: {glyph: '✓', from: '#34c759', to: '#0a84ff'},
    lines: ['Kuitansi SPP'],
    entry: 'fade',
    size: 'title',
    sfx: 'swish',
  },
  {
    beats: 4,
    bg: 'offWhite',
    sceneId: 'financeSpp',
    move: 'static',
    extraSfx: [
      {name: 'click', atBeat: 1.6, volume: 1.05},
      {name: 'swish', atBeat: 1.85, volume: 0.85},
    ],
  },

  // Break (beats 48-55 = 4.0s): drums drop out — Pilot Rp 0 + 3 roles kinetic swap + riser
  {
    beats: 4,
    bg: 'white',
    spec: {value: 'Rp 0', label: 'Pilot 1 bulan sekolah perintis', gradient: ['#30d158', '#0a84ff']},
    entry: 'scaleDown',
    sfx: 'swish',
  },
  {
    beats: 4,
    bg: 'gradient',
    gradient: ['#0a84ff', '#5e5ce6'],
    swap: {
      prefix: 'Untuk ',
      words: ['Wali Murid.', 'Guru.', 'Tata Usaha.'],
      everyBeats: 1.33,
      accent: '#ffd60a',
    },
    sfx: 'riser',
  },

  // Final 2 bars (beats 56-63 = 4.0s): clean 4-card Bento summary building straight to beat-64 HIT
  {
    beats: 8,
    bg: 'black',
    sceneId: 'bentoSummary',
    move: 'static',
    extraSfx: [
      {name: 'click', atBeat: 0.0, volume: 0.85},
      {name: 'click', atBeat: 1.47, volume: 0.85},
      {name: 'click', atBeat: 2.93, volume: 0.85},
      {name: 'click', atBeat: 4.4, volume: 0.95},
    ],
  },

  // Beat 64 (frame 960) = bed's closing HIT — tightly trimmed to ring-out (~2.83s, zero dead silence!)
  {
    beats: 5,
    bg: 'black',
    sceneId: 'finaleLogo',
    move: 'static',
  },
];

const storyCards: Card[] = cards.map((card, index) => {
  if (index === 0) {
    return {
      ...card,
      device: card.device
        ? {
            ...card.device,
            x: 50,
            y: 62,
            heightPct: 51,
            cardWidthPct: 36,
            cardFontPct: 1.38,
            cardStartY: 25,
            cardStepY: 21,
          }
        : undefined,
      x: 50,
      y: 19,
      align: 'center',
    };
  }
  if (card.sceneId === 'guardianCalendar') {
    return {
      ...card,
      x: 50,
      y: 20,
      align: 'center',
    };
  }
  return card;
});

const props: RecapProps = {
  bpm: 120,
  cards,
  music: 'music.wav',
  sfxVolume: 0.48,
  tailFrames: 10,
  musicFadeOutFrames: 18,
};

const storyProps: RecapProps = {
  ...props,
  cards: storyCards,
};

export const Root: React.FC = () => (
  <>
    <Composition
      id="NeoScholaRecap"
      component={Recap}
      defaultProps={props}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={recapDuration(props, 30)}
    />
    <Composition
      id="NeoScholaStory"
      component={Recap}
      defaultProps={storyProps}
      fps={30}
      width={1080}
      height={1920}
      durationInFrames={recapDuration(storyProps, 30)}
    />
  </>
);
