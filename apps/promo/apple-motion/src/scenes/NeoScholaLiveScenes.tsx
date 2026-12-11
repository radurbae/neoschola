import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {DeviceFrame} from '../apple-motion/DeviceFrame';
import {SPRING, TYPE} from '../apple-motion/tokens';

const FONT = TYPE.family;

const BrandMark: React.FC<{size?: number}> = ({size = 38}) => (
  <svg width={size} height={size} viewBox="0 0 128 128" fill="none">
    <rect width="128" height="128" rx="30" fill="#141416" />
    <rect x="30" y="30" width="16" height="68" rx="8" fill="#FAF3DF" />
    <rect x="82" y="48" width="16" height="50" rx="8" fill="#FAF3DF" />
    <path d="M38 38L88 88" stroke="#FAF3DF" strokeWidth="16" strokeLinecap="round" />
    <rect x="82" y="26" width="16" height="16" rx="8" fill="#3B82F6" />
  </svg>
);

/**
 * Scene 1: Live Animated Teacher Per-Session Attendance (WIB)
 * Button "Semua Hadir" gets pressed -> student pills cascade-flip to Mint Hadir -> live counter rolls -> saved toast pops.
 */
export const TeacherAttendanceLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const cardEnter = spring({frame, fps, config: SPRING.camera});
  const tapFrame = 20; // beat ~1.33
  const tapped = frame >= tapFrame;
  const tapPulse = spring({frame: Math.max(0, frame - tapFrame), fps, config: {damping: 14, stiffness: 220, mass: 0.7}});
  const btnScale = tapped ? 1 - 0.06 * Math.sin(Math.min(1, (frame - tapFrame) / 8) * Math.PI) : 1;

  const toastEnter = spring({frame: Math.max(0, frame - 46), fps, config: SPRING.textIn});
  const hadirCount = Math.round(interpolate(frame, [tapFrame, tapFrame + 22], [1, 31], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));

  const students = [
    {name: 'Raka Pratama', nis: '202404001', autoIzin: false, flipAt: tapFrame + 2},
    {name: 'Dimas Mahendra', nis: '202404002', autoIzin: true, flipAt: 0},
    {name: 'Alya Zahra Putri', nis: '202404003', autoIzin: false, flipAt: tapFrame + 6},
    {name: 'Fajar Nugroho', nis: '202404004', autoIzin: false, flipAt: tapFrame + 10},
  ];

  return (
    <AbsoluteFill style={{fontFamily: FONT, justifyContent: 'center', alignItems: 'center', background: '#F5F5F7'}}>
      <div
        style={{
          width: isPortrait ? 940 : 1480,
          height: isPortrait ? undefined : 860,
          borderRadius: 34,
          background: '#FFFFFF',
          boxShadow: '0 40px 100px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.06)',
          display: 'flex',
          flexDirection: isPortrait ? 'column' : 'row',
          overflow: 'hidden',
          transform: `translateY(${(1 - cardEnter) * 44}px) scale(${0.96 + 0.04 * cardEnter})`,
          opacity: interpolate(cardEnter, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}),
        }}
      >
        {isPortrait ? (
          <div style={{background: '#141416', padding: '22px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
              <BrandMark size={38} />
              <div style={{color: '#FAF3DF', fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em'}}>NeoSchola</div>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                borderRadius: 999,
                background: '#D8EFE2',
                color: '#14532D',
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              <span style={{width: 9, height: 9, borderRadius: 99, background: '#16A34A'}} />
              Dibuka · WIB
            </div>
          </div>
        ) : (
          /* Obsidian Sidebar */
          <div style={{width: 260, background: '#141416', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 10}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 12, marginBottom: 26}}>
              <BrandMark size={40} />
              <div style={{color: '#FAF3DF', fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em'}}>NeoSchola</div>
            </div>
            {['Ringkasan', 'Presensi', 'Izin', 'Akademik', 'Pengumuman'].map((item) => {
              const active = item === 'Presensi';
              return (
                <div
                  key={item}
                  style={{
                    padding: '13px 16px',
                    borderRadius: 14,
                    background: active ? 'rgba(255,255,255,0.12)' : 'transparent',
                    color: active ? '#FFFFFF' : '#8E8E93',
                    fontSize: 17,
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  {item}
                </div>
              );
            })}
          </div>
        )}

        {/* Main Panel */}
        <div style={{flex: 1, padding: isPortrait ? '28px 30px 30px' : '34px 40px', display: 'flex', flexDirection: 'column', gap: isPortrait ? 18 : 22, position: 'relative'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div>
              <div style={{fontSize: isPortrait ? 34 : 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#141416'}}>Presensi Pelajaran</div>
              <div style={{fontSize: isPortrait ? 17 : 16, color: '#6E6E73', marginTop: 4}}>
                {isPortrait ? 'Kelas 4A · Matematika (07:15 – 08:45 WIB)' : 'Kelas 4A · Matematika (07:15 – 08:45 WIB) · Ani Wijayanti, S.Pd.'}
              </div>
            </div>
            {!isPortrait ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 18px',
                  borderRadius: 999,
                  background: '#D8EFE2',
                  color: '#14532D',
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                <span style={{width: 10, height: 10, borderRadius: 99, background: '#16A34A'}} />
                Dibuka · WIB
              </div>
            ) : null}
          </div>

          {/* 3 Pastel Stat Cards */}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: isPortrait ? 14 : 16}}>
            <div style={{background: '#E3F5EB', borderRadius: 22, padding: isPortrait ? '18px 20px' : '20px 24px'}}>
              <div style={{fontSize: 40, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#141416'}}>{hadirCount}</div>
              <div style={{fontSize: 15, fontWeight: 600, color: '#166534'}}>Siswa Hadir</div>
            </div>
            <div style={{background: '#FEF3D6', borderRadius: 22, padding: isPortrait ? '18px 20px' : '20px 24px'}}>
              <div style={{fontSize: 40, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#141416'}}>0</div>
              <div style={{fontSize: 15, fontWeight: 600, color: '#92400E'}}>Sakit</div>
            </div>
            <div style={{background: '#E3F0FD', borderRadius: 22, padding: isPortrait ? '18px 20px' : '20px 24px'}}>
              <div style={{fontSize: 40, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#141416'}}>1</div>
              <div style={{fontSize: 15, fontWeight: 600, color: '#1E40AF'}}>Izin Disetujui</div>
            </div>
          </div>

          {/* Action Toolbar with live press on "Semua Hadir" */}
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8F9FA', borderRadius: 18, padding: '14px 20px', border: '1px solid #E5E7EB'}}>
            <div style={{fontSize: 17, fontWeight: 700, color: '#141416'}}>Daftar Siswa · 32 Murid</div>
            <div style={{display: 'flex', gap: 12}}>
              {!isPortrait ? (
                <div style={{padding: '11px 18px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #D1D5DB', fontSize: 15, fontWeight: 700, color: '#141416'}}>
                  ↓ Ekspor Excel
                </div>
              ) : null}
              <div
                style={{
                  padding: isPortrait ? '12px 24px' : '11px 22px',
                  borderRadius: 12,
                  background: tapped ? '#166534' : '#141416',
                  color: '#FFFFFF',
                  fontSize: isPortrait ? 16 : 15,
                  fontWeight: 700,
                  transform: `scale(${btnScale})`,
                  boxShadow: tapped ? `0 0 0 ${Math.round(tapPulse * 10)}px rgba(22,163,74,${Math.max(0, 0.35 - tapPulse * 0.35)})` : 'none',
                }}
              >
                ✓✓ Semua Hadir
              </div>
            </div>
          </div>

          {/* Student Rows Cascade */}
          <div style={{display: 'grid', gridTemplateColumns: isPortrait ? '1fr' : '1fr 1fr', gap: isPortrait ? 12 : 14}}>
            {students.map((s) => {
              const isFlipped = s.autoIzin || frame >= s.flipAt;
              const flipP = s.autoIzin ? 1 : spring({frame: Math.max(0, frame - s.flipAt), fps, config: {damping: 14, stiffness: 200, mass: 0.7}});
              return (
                <div
                  key={s.nis}
                  style={{
                    borderRadius: 18,
                    border: '1px solid #E5E7EB',
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#FFFFFF',
                  }}
                >
                  <div>
                    <div style={{fontSize: isPortrait ? 20 : 18, fontWeight: 700, color: '#141416'}}>{s.name}</div>
                    <div style={{fontSize: isPortrait ? 14 : 13, color: '#6E6E73'}}>NIS {s.nis}</div>
                  </div>
                  <div style={{display: 'flex', gap: 8, alignItems: 'center'}}>
                    {s.autoIzin ? (
                      <div style={{padding: '8px 16px', borderRadius: 999, background: '#DCEBFB', color: '#1E3A8A', fontSize: 15, fontWeight: 700}}>
                        Izin Disetujui
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: '8px 18px',
                          borderRadius: 999,
                          background: isFlipped ? '#D8EFE2' : '#F3F4F6',
                          color: isFlipped ? '#14532D' : '#9CA3AF',
                          fontSize: 15,
                          fontWeight: 800,
                          transform: `scale(${isFlipped ? 0.88 + 0.12 * flipP : 1})`,
                        }}
                      >
                        {isFlipped ? '✓ Hadir' : 'Belum'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Sync Toast */}
          <div
            style={
              isPortrait
                ? {
                    marginTop: 4,
                    background: '#141416',
                    color: '#FAF3DF',
                    padding: '15px 22px',
                    borderRadius: 18,
                    fontSize: 17,
                    fontWeight: 700,
                    textAlign: 'center',
                    opacity: toastEnter,
                    transform: `translateY(${(1 - toastEnter) * 16}px)`,
                  }
                : {
                    position: 'absolute',
                    bottom: 24,
                    right: 40,
                    background: '#141416',
                    color: '#FAF3DF',
                    padding: '14px 24px',
                    borderRadius: 999,
                    fontSize: 16,
                    fontWeight: 700,
                    boxShadow: '0 16px 36px rgba(0,0,0,0.22)',
                    opacity: toastEnter,
                    transform: `translateY(${(1 - toastEnter) * 24}px)`,
                  }
            }
          >
            ✓ Presensi tersimpan · Otomatis direkap ke TU &amp; Wali
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 2: Live Animated Guardian Interactive Monthly Calendar inside Apple DeviceFrame
 * Day focus visibly jumps 23 (Sakit) -> 30 (Hadir + Session Dot) and morphs the detail panel below in real time!
 */
export const GuardianCalendarLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  // Tap 1: day 23 (0..38), Tap 2: day 30 (38..end)
  const switchFrame = 38;
  const activeDay = frame < switchFrame ? 23 : 30;
  const detailP = spring({
    frame: frame < switchFrame ? frame : frame - switchFrame,
    fps,
    config: SPRING.textIn,
  });

  const days = [
    {d: 16, st: null}, {d: 17, st: null}, {d: 18, st: 'H'}, {d: 19, st: 'H'}, {d: 20, st: 'H'}, {d: 21, st: null}, {d: 22, st: null},
    {d: 23, st: 'S'}, {d: 24, st: 'H'}, {d: 25, st: 'H'}, {d: 26, st: 'I'}, {d: 27, st: 'H'}, {d: 28, st: null}, {d: 29, st: null},
    {d: 30, st: 'H', hasSess: true},
  ];

  const toneFor = (st: string | null) => {
    if (st === 'H') return {bg: '#D8EFE2', fg: '#14532D'};
    if (st === 'S') return {bg: '#FCEFC5', fg: '#78350F'};
    if (st === 'I') return {bg: '#DCEBFB', fg: '#1E3A8A'};
    return {bg: 'transparent', fg: '#71717A'};
  };

  return (
    <DeviceFrame
      heightPct={isPortrait ? 52 : 88}
      y={isPortrait ? 57 : 52}
      x={isPortrait ? 50 : 30}
      entry="rise"
      pushPctPerSec={0}
      screenColor="#F8F9FA"
      wallpaper={null}
    >
      <div style={{width: '100%', height: '100%', padding: '56px 22px 20px', fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: 14, background: '#F8F9FA'}}>
        {/* Header */}
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <div style={{fontSize: 22, fontWeight: 800, color: '#141416', letterSpacing: '-0.02em'}}>Presensi</div>
          <div style={{padding: '6px 12px', borderRadius: 999, background: '#141416', color: '#FAF3DF', fontSize: 12, fontWeight: 700}}>+ Ajukan Izin</div>
        </div>

        {/* Interactive Calendar Card */}
        <div style={{background: '#FFFFFF', borderRadius: 24, padding: '16px 14px', border: '1px solid #E4E4E7', display: 'flex', flexDirection: 'column', gap: 12}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{fontSize: 16, fontWeight: 800, color: '#141416'}}>November 2026</div>
            <div style={{padding: '4px 10px', borderRadius: 999, background: '#D8EFE2', color: '#14532D', fontSize: 11, fontWeight: 700}}>78% Hadir</div>
          </div>

          <div style={{display: 'flex', gap: 6}}>
            {['Semua', 'Hadir (7)', 'Sakit (1)', 'Izin (1)'].map((c, idx) => (
              <div
                key={c}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  background: idx === 0 ? '#141416' : '#F4F4F5',
                  color: idx === 0 ? '#FFFFFF' : '#52525B',
                }}
              >
                {c}
              </div>
            ))}
          </div>

          <div style={{display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5, textAlign: 'center'}}>
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((w) => (
              <div key={w} style={{fontSize: 11, fontWeight: 700, color: '#71717A', paddingBottom: 4}}>{w}</div>
            ))}
            {days.map((cell) => {
              const selected = cell.d === activeDay;
              const t = toneFor(cell.st);
              return (
                <div
                  key={cell.d}
                  style={{
                    height: 44,
                    borderRadius: 12,
                    background: selected ? '#141416' : t.bg,
                    color: selected ? '#FFFFFF' : t.fg,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13,
                    fontWeight: selected ? 800 : 700,
                    transform: selected ? 'scale(1.06)' : 'scale(1)',
                    boxShadow: selected ? '0 6px 16px rgba(0,0,0,0.22)' : 'none',
                  }}
                >
                  <span>{cell.d}</span>
                  {cell.hasSess && (
                    <span style={{width: 4, height: 4, borderRadius: 99, background: selected ? '#FCEFC5' : '#14532D', marginTop: 2}} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Morphing Detail Card */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: 24,
            padding: '16px 16px',
            border: '1px solid #E4E4E7',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            opacity: interpolate(detailP, [0, 0.35], [0.2, 1], {extrapolateRight: 'clamp'}),
            transform: `translateY(${(1 - detailP) * 18}px)`,
          }}
        >
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{fontSize: 14, fontWeight: 800, color: '#141416'}}>
              {activeDay === 23 ? 'Senin, 23 November 2026' : 'Senin, 30 November 2026'}
            </div>
            <div
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                background: activeDay === 23 ? '#FCEFC5' : '#D8EFE2',
                color: activeDay === 23 ? '#78350F' : '#14532D',
              }}
            >
              {activeDay === 23 ? 'Sakit' : 'Hadir'}
            </div>
          </div>

          {activeDay === 23 ? (
            <div style={{background: '#FEF9E7', borderRadius: 14, padding: '12px 13px', fontSize: 12, color: '#78350F', lineHeight: 1.45}}>
              <div style={{fontWeight: 800, marginBottom: 3}}>Izin Sakit · Disetujui Wali Kelas</div>
              <div>Surat dokter demam — otomatis tercatat di presensi kelas 4A.</div>
            </div>
          ) : (
            <>
              <div style={{display: 'flex', gap: 8}}>
                <div style={{padding: '6px 10px', borderRadius: 10, background: '#F4F4F5', fontSize: 11, fontWeight: 700, color: '#141416'}}>Masuk: 06:48 WIB</div>
                <div style={{padding: '6px 10px', borderRadius: 10, background: '#F4F4F5', fontSize: 11, fontWeight: 700, color: '#141416'}}>Pulang: 13:30 WIB</div>
              </div>
              <div style={{background: '#F8F9FA', borderRadius: 14, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8}}>
                <div style={{fontSize: 11, fontWeight: 800, color: '#52525B'}}>Rincian per Jam Pelajaran (2)</div>
                {[
                  {subj: 'Bahasa Indonesia', time: '09:45–11:15 WIB', note: 'Aktif presentasi kelompok'},
                  {subj: 'Pendidikan Agama', time: '07:45–09:15 WIB', note: 'Tepat waktu'},
                ].map((si) => (
                  <div key={si.subj} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                    <div>
                      <div style={{fontSize: 12, fontWeight: 700, color: '#141416'}}>{si.subj}</div>
                      <div style={{fontSize: 10, color: '#71717A'}}>{si.time} · {si.note}</div>
                    </div>
                    <div style={{padding: '3px 8px', borderRadius: 999, background: '#D8EFE2', color: '#14532D', fontSize: 10, fontWeight: 800}}>Hadir</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </DeviceFrame>
  );
};

/**
 * Scene 3: Live Announcement + Real-time Read Receipts Counter (18/32 -> 32/32 Dibaca)
 */
export const AnnouncementReceiptsLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const enter = spring({frame, fps, config: SPRING.camera});
  const readCount = Math.round(interpolate(frame, [8, 52], [18, 32], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const pct = Math.round((readCount / 32) * 100);

  const readers = [
    {name: 'Budi Santoso', child: 'Wali Raka · 4A', at: 10, time: '11:30 WIB'},
    {name: 'Siti Rahmawati', child: 'Wali Dimas · 4A', at: 20, time: '11:31 WIB'},
    {name: 'Dewi Kartika', child: 'Wali Alya · 4A', at: 30, time: '11:31 WIB'},
    {name: 'Hendra Wijaya', child: 'Wali Fajar · 4A', at: 40, time: '11:32 WIB'},
  ];

  return (
    <AbsoluteFill style={{fontFamily: FONT, justifyContent: 'center', alignItems: 'center', background: '#000000'}}>
      <div
        style={{
          width: isPortrait ? 940 : 1460,
          display: 'grid',
          gridTemplateColumns: isPortrait ? '1fr' : '1.1fr 0.9fr',
          gap: isPortrait ? 24 : 32,
          transform: `translateY(${(1 - enter) * 40}px) scale(${0.96 + 0.04 * enter})`,
          opacity: interpolate(enter, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}),
        }}
      >
        {/* Left / Top: Announcement Card */}
        <div style={{background: '#161619', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 34, padding: isPortrait ? '32px 34px' : '40px 42px', display: 'flex', flexDirection: 'column', gap: isPortrait ? 18 : 22}}>
          <div style={{display: 'flex', gap: 12, alignItems: 'center'}}>
            <span style={{padding: '8px 16px', borderRadius: 999, background: 'rgba(239,68,68,0.2)', color: '#FCA5A5', fontSize: 15, fontWeight: 800, letterSpacing: '0.04em'}}>DARURAT</span>
            <span style={{padding: '8px 16px', borderRadius: 999, background: 'rgba(252,239,197,0.16)', color: '#FCEFC5', fontSize: 15, fontWeight: 700}}>Disematkan · Semua Warga</span>
          </div>
          <div style={{fontSize: isPortrait ? 34 : 38, lineHeight: 1.18, fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.03em'}}>
            Pemberitahuan Cuaca Ekstrem &amp; Penjemputan Lebih Awal
          </div>
          <div style={{fontSize: isPortrait ? 19 : 20, lineHeight: 1.5, color: '#A1A1AA'}}>
            Kegiatan belajar mengajar hari ini berakhir pukul 11.30 WIB. Mohon Bapak/Ibu wali murid menjemput putra-putri tepat waktu melalui gerbang utama sekolah.
          </div>

          {/* Live Read Progress Bar */}
          <div style={{marginTop: 'auto', background: '#202026', borderRadius: 22, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
              <div style={{fontSize: 18, fontWeight: 700, color: '#D4D4D8'}}>Status Konfirmasi Baca</div>
              <div style={{fontSize: isPortrait ? 26 : 30, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#D8EFE2'}}>{readCount}/32 Wali ({pct}%)</div>
            </div>
            <div style={{height: 14, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden'}}>
              <div style={{height: '100%', width: `${pct}%`, borderRadius: 99, background: 'linear-gradient(90deg, #3B82F6, #34D399)'}} />
            </div>
          </div>
        </div>

        {/* Right / Bottom: Live Reader Feed */}
        <div style={{background: '#161619', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 34, padding: isPortrait ? '28px 32px' : '36px 36px', display: 'flex', flexDirection: 'column', gap: isPortrait ? 14 : 18}}>
          <div style={{fontSize: 22, fontWeight: 800, color: '#FAF3DF'}}>Terbaca Secara Langsung</div>
          {readers.map((r) => {
            const p = spring({frame: Math.max(0, frame - r.at), fps, config: SPRING.textIn});
            const visible = frame >= r.at;
            return (
              <div
                key={r.name}
                style={{
                  background: '#222228',
                  borderRadius: 20,
                  padding: isPortrait ? '15px 20px' : '18px 22px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  opacity: visible ? p : 0.15,
                  transform: `translateX(${visible ? (1 - p) * 28 : 28}px)`,
                }}
              >
                <div>
                  <div style={{fontSize: 19, fontWeight: 700, color: '#FFFFFF'}}>{r.name}</div>
                  <div style={{fontSize: 14, color: '#A1A1AA', marginTop: 2}}>{r.child}</div>
                </div>
                <div style={{padding: '8px 14px', borderRadius: 999, background: 'rgba(52,211,153,0.16)', color: '#6EE7B7', fontSize: 14, fontWeight: 700}}>
                  ✓ {r.time}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 4: Live Academic — Excel Student Import (.xlsx) + Report Card PDF Bars Animating Live
 */
export const AcademicReportLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const enter = spring({frame, fps, config: SPRING.camera});
  const importedCount = Math.round(interpolate(frame, [6, 28], [0, 32], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const pdfReady = frame >= 34;
  const pdfP = spring({frame: Math.max(0, frame - 34), fps, config: SPRING.textIn});

  const subjects = [
    {name: 'Matematika', score: 92, color: '#3B82F6', delay: 14},
    {name: 'Bahasa Indonesia', score: 94, color: '#10B981', delay: 20},
    {name: 'IPAS (Sains & Sosial)', score: 89, color: '#8B5CF6', delay: 26},
    {name: 'Bahasa Inggris', score: 91, color: '#F59E0B', delay: 32},
  ];

  return (
    <AbsoluteFill style={{fontFamily: FONT, justifyContent: 'center', alignItems: 'center', background: '#F5F5F7'}}>
      <div
        style={{
          width: isPortrait ? 940 : 1460,
          display: 'grid',
          gridTemplateColumns: isPortrait ? '1fr' : '0.88fr 1.12fr',
          gap: isPortrait ? 24 : 30,
          transform: `translateY(${(1 - enter) * 40}px)`,
          opacity: interpolate(enter, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}),
        }}
      >
        {/* Left / Top: Excel .xlsx Importer */}
        <div style={{background: '#141416', color: '#FAF3DF', borderRadius: 34, padding: isPortrait ? '30px 34px' : '38px 36px', display: 'flex', flexDirection: 'column', gap: isPortrait ? 16 : 22, boxShadow: '0 32px 80px rgba(0,0,0,0.16)'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{display: 'inline-flex', padding: '8px 16px', borderRadius: 999, background: 'rgba(52,211,153,0.18)', color: '#6EE7B7', fontSize: 15, fontWeight: 800}}>
              IMPOR MASSAL EXCEL
            </div>
            {isPortrait ? (
              <div style={{fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: '#FAF3DF'}}>data-siswa-4A.xlsx</div>
            ) : null}
          </div>
          {!isPortrait ? (
            <div style={{fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15}}>
              data-siswa-4A.xlsx
            </div>
          ) : null}
          <div style={{background: '#222228', borderRadius: 22, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 12}}>
            <div style={{display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 700}}>
              <span style={{color: '#D4D4D8'}}>Siswa Tervalidasi</span>
              <span style={{color: '#6EE7B7', fontVariantNumeric: 'tabular-nums'}}>{importedCount} / 32</span>
            </div>
            <div style={{height: 14, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden'}}>
              <div style={{height: '100%', width: `${(importedCount / 32) * 100}%`, borderRadius: 99, background: '#34D399'}} />
            </div>
            <div style={{fontSize: 15, color: '#A1A1AA'}}>NIS, Kelas, dan akun wali terpetakan otomatis tanpa input manual.</div>
          </div>
          <div style={{marginTop: 'auto', padding: '15px 22px', borderRadius: 18, background: importedCount === 32 ? '#D8EFE2' : '#26262E', color: importedCount === 32 ? '#14532D' : '#8E8E93', fontSize: 18, fontWeight: 800, textAlign: 'center'}}>
            {importedCount === 32 ? '✓ 32 Siswa Berhasil Diimpor' : 'Memvalidasi baris Excel...'}
          </div>
        </div>

        {/* Right / Bottom: Live Report Card PDF Preview */}
        <div style={{background: '#FFFFFF', borderRadius: 34, padding: isPortrait ? '30px 34px' : '38px 42px', border: '1px solid #E4E4E7', boxShadow: '0 32px 80px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: isPortrait ? 18 : 22}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
            <div>
              <div style={{fontSize: isPortrait ? 26 : 28, fontWeight: 800, color: '#141416', letterSpacing: '-0.02em'}}>Rapor Digital · Semester Ganjil</div>
              <div style={{fontSize: 16, color: '#6E6E73'}}>Raka Pratama · Kelas 4A · UH · UTS · UAS</div>
            </div>
            <div style={{padding: '10px 18px', borderRadius: 999, background: pdfReady ? '#141416' : '#F4F4F5', color: pdfReady ? '#FAF3DF' : '#71717A', fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', transform: `scale(${pdfReady ? 0.94 + 0.06 * pdfP : 1})`}}>
              {pdfReady ? '✓ Unduh Rapor PDF' : 'Menyusun Rapor...'}
            </div>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: isPortrait ? 15 : 18, marginTop: 4}}>
            {subjects.map((sub) => {
              const fill = spring({frame: Math.max(0, frame - sub.delay), fps, config: {damping: 18, stiffness: 120, mass: 1}});
              const displayScore = Math.round(sub.score * fill);
              return (
                <div key={sub.name} style={{display: 'flex', flexDirection: 'column', gap: 8}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 700, color: '#141416'}}>
                    <span>{sub.name}</span>
                    <span style={{fontVariantNumeric: 'tabular-nums'}}>{displayScore}</span>
                  </div>
                  <div style={{height: 16, borderRadius: 99, background: '#F1F5F9', overflow: 'hidden'}}>
                    <div style={{height: '100%', width: `${sub.score * fill}%`, borderRadius: 99, background: sub.color}} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 5: Live TU SPP Verification -> Instant Digital Receipt Flip + Excel Export
 */
export const FinanceSppLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const enter = spring({frame, fps, config: SPRING.camera});
  const approveAt = 24;
  const approved = frame >= approveAt;
  const flipP = spring({frame: Math.max(0, frame - approveAt), fps, config: SPRING.textIn});

  return (
    <AbsoluteFill style={{fontFamily: FONT, justifyContent: 'center', alignItems: 'center', background: '#F5F5F7'}}>
      <div
        style={{
          width: isPortrait ? 940 : 1380,
          display: 'grid',
          gridTemplateColumns: isPortrait ? '1fr' : '1fr 1fr',
          gap: isPortrait ? 26 : 34,
          alignItems: 'center',
          transform: `translateY(${(1 - enter) * 40}px)`,
          opacity: interpolate(enter, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}),
        }}
      >
        {/* Left / Top: TU Verification Card */}
        <div style={{background: '#FFFFFF', borderRadius: 34, padding: isPortrait ? '32px 34px' : '38px 40px', border: '1px solid #E4E4E7', boxShadow: '0 30px 80px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: isPortrait ? 18 : 20}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{fontSize: 15, fontWeight: 800, color: '#6E6E73', letterSpacing: '0.06em'}}>VERIFIKASI TATA USAHA</div>
            <div style={{padding: '7px 14px', borderRadius: 999, background: approved ? '#D8EFE2' : '#FCEFC5', color: approved ? '#14532D' : '#78350F', fontSize: 14, fontWeight: 800}}>
              {approved ? '✓ Terverifikasi' : 'Menunggu'}
            </div>
          </div>
          <div style={{fontSize: 28, fontWeight: 800, color: '#141416'}}>Iuran SPP · November 2026</div>
          <div style={{fontSize: 17, color: '#52525B'}}>Dimas Mahendra · Kelas 4A · VA-881020261120</div>
          <div style={{fontSize: 48, fontWeight: 800, letterSpacing: '-0.03em', color: '#141416', fontVariantNumeric: 'tabular-nums'}}>Rp 250.000</div>

          <div style={{display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 12, marginTop: 6}}>
            <div style={{padding: '16px', borderRadius: 16, border: '1px solid #FCA5A5', color: '#DC2626', fontSize: 17, fontWeight: 700, textAlign: 'center'}}>
              Tolak
            </div>
            <div
              style={{
                padding: '16px',
                borderRadius: 16,
                background: approved ? '#166534' : '#141416',
                color: '#FFFFFF',
                fontSize: 17,
                fontWeight: 800,
                textAlign: 'center',
                transform: approved ? `scale(${1 - 0.04 * Math.sin(Math.min(1, (frame - approveAt) / 8) * Math.PI)})` : 'scale(1)',
              }}
            >
              {approved ? '✓ Disetujui Lunas' : 'Setujui Pembayaran'}
            </div>
          </div>
        </div>

        {/* Right / Bottom: Digital Receipt Slide-In (Apple Wallet feel) */}
        <div
          style={{
            background: '#141416',
            color: '#FAF3DF',
            borderRadius: 34,
            padding: isPortrait ? '34px 36px' : '40px 42px',
            boxShadow: '0 36px 90px rgba(0,0,0,0.28)',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            opacity: approved ? 0.25 + 0.75 * flipP : 0.25,
            transform: `translateY(${approved ? (1 - flipP) * 44 : 44}px) scale(${approved ? 0.94 + 0.06 * flipP : 0.94})`,
          }}
        >
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
              <BrandMark size={34} />
              <span style={{fontSize: 18, fontWeight: 800}}>Kuitansi Digital</span>
            </div>
            <span style={{padding: '7px 14px', borderRadius: 999, background: '#D8EFE2', color: '#14532D', fontSize: 14, fontWeight: 800}}>LUNAS</span>
          </div>
          <div style={{borderTop: '1px dashed rgba(250,243,223,0.2)', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 17}}>
            <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: '#A1A1AA'}}>Nomor Kuitansi</span><strong>KWT-2026-1104</strong></div>
            <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: '#A1A1AA'}}>Peserta Didik</span><strong>Dimas Mahendra (4A)</strong></div>
            <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: '#A1A1AA'}}>Nominal</span><strong>Rp 250.000</strong></div>
          </div>
          <div style={{marginTop: 8, padding: '14px 18px', borderRadius: 16, background: 'rgba(250,243,223,0.1)', fontSize: 15, fontWeight: 700, color: '#93C5FD', textAlign: 'center'}}>
            ↓ Rekap Bulanan Siap Ekspor ke Excel (.xlsx)
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 5B: Apple Keynote "Everything in One Place" Bento Summary (beats 56-63 = 4.0s)
 * Replaces abstract icon wall with 4 concrete NeoSchola v1.0.0 feature tiles building cleanly to the beat-64 hit.
 */
export const BentoSummaryLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const tiles = [
    {
      at: 0,
      bg: '#D8EFE2',
      accent: '#14532D',
      tag: 'PRESENSI',
      title: 'Per Jam WIB & Kalender Wali',
      sub: 'Otomatis direkap ke TU + izin 1 klik',
    },
    {
      at: 22,
      bg: '#FCEFC5',
      accent: '#78350F',
      tag: 'KOMUNIKASI',
      title: 'Edaran + Status Terbaca',
      sub: 'Pantau wali yang sudah membaca',
    },
    {
      at: 44,
      bg: '#DCEBFB',
      accent: '#1E3A8A',
      tag: 'AKADEMIK',
      title: 'Nilai, Rapor PDF & Excel',
      sub: 'Impor siswa & ekspor rekap .xlsx',
    },
    {
      at: 66,
      bg: '#FAF3DF',
      accent: '#141416',
      tag: 'KEUANGAN',
      title: 'Verifikasi & Kuitansi SPP',
      sub: 'Nomor kuitansi digital permanen',
    },
  ];

  return (
    <AbsoluteFill style={{fontFamily: FONT, background: '#0A0A0C', justifyContent: 'center', alignItems: 'center'}}>
      <div style={{width: isPortrait ? 940 : 1480, display: 'flex', flexDirection: 'column', gap: isPortrait ? 22 : 28}}>
        <div
          style={{
            display: 'flex',
            flexDirection: isPortrait ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isPortrait ? 'flex-start' : 'center',
            gap: isPortrait ? 12 : 0,
          }}
        >
          <div style={{padding: '8px 18px', borderRadius: 999, background: 'rgba(250,243,223,0.12)', color: '#FAF3DF', fontSize: 16, fontWeight: 700, order: isPortrait ? 0 : 1}}>
            NeoSchola v1.0.0
          </div>
          <div style={{fontSize: isPortrait ? 44 : 42, fontWeight: 800, color: '#FAF3DF', letterSpacing: '-0.03em', lineHeight: 1.12, order: isPortrait ? 1 : 0}}>
            Semua Alur Sekolah. Satu Portal.
          </div>
        </div>

        <div style={{display: 'grid', gridTemplateColumns: isPortrait ? '1fr' : '1fr 1fr', gap: isPortrait ? 16 : 24}}>
          {tiles.map((t) => {
            const p = spring({frame: Math.max(0, frame - t.at), fps, config: SPRING.textIn});
            const shown = frame >= t.at;
            return (
              <div
                key={t.tag}
                style={{
                  background: t.bg,
                  borderRadius: isPortrait ? 28 : 32,
                  padding: isPortrait ? '26px 30px' : '34px 36px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  opacity: shown ? interpolate(p, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}) : 0,
                  transform: `translateY(${shown ? (1 - p) * 32 : 32}px) scale(${shown ? 0.95 + 0.05 * p : 0.95})`,
                }}
              >
                <div style={{fontSize: 14, fontWeight: 800, letterSpacing: '0.08em', color: t.accent}}>{t.tag}</div>
                <div style={{fontSize: isPortrait ? 30 : 32, fontWeight: 800, letterSpacing: '-0.025em', color: '#141416', lineHeight: 1.15}}>{t.title}</div>
                <div style={{fontSize: isPortrait ? 18 : 19, fontWeight: 500, color: '#3F3F46'}}>{t.sub}</div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 6: Apple Keynote Closing Hit Finale — Gerbang Buku Logo + Wordmark + Crisp CTA (zero dead hold)
 */
export const FinaleLogoLive: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const isPortrait = height > width;

  const logoP = spring({frame, fps, config: SPRING.textIn});
  const textP = spring({frame: Math.max(0, frame - 5), fps, config: SPRING.textIn});
  const ctaP = spring({frame: Math.max(0, frame - 12), fps, config: SPRING.textIn});
  const logoScale = interpolate(logoP, [0, 1], [1.18, 1]);
  const gentleZoom = 1 + (frame / fps) * 0.014;

  return (
    <AbsoluteFill
      style={{
        fontFamily: FONT,
        background: 'radial-gradient(circle at 50% 44%, #1A1E2B 0%, #070709 65%, #000000 100%)',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isPortrait ? 30 : 26, transform: `scale(${gentleZoom})`}}>
        <div
          style={{
            transform: `scale(${logoScale})`,
            opacity: interpolate(logoP, [0, 0.25], [0, 1], {extrapolateRight: 'clamp'}),
            borderRadius: 44,
            boxShadow: '0 28px 90px rgba(59, 130, 246, 0.32), 0 0 0 1.5px rgba(250, 243, 223, 0.2)',
          }}
        >
          <svg width={isPortrait ? 184 : 164} height={isPortrait ? 184 : 164} viewBox="0 0 128 128" fill="none">
            <rect width="128" height="128" rx="30" fill="#141416" />
            <rect x="30" y="30" width="16" height="68" rx="8" fill="#FAF3DF" />
            <rect x="82" y="48" width="16" height="50" rx="8" fill="#FAF3DF" />
            <path d="M38 38L88 88" stroke="#FAF3DF" strokeWidth="16" strokeLinecap="round" />
            <rect x="82" y="26" width="16" height="16" rx="8" fill="#3B82F6" />
          </svg>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: isPortrait ? 14 : 16,
            opacity: interpolate(textP, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'}),
            transform: `translateY(${(1 - textP) * 20}px)`,
          }}
        >
          <span style={{fontSize: isPortrait ? 86 : 104, fontWeight: 800, letterSpacing: '-0.04em', color: '#FFFFFF', lineHeight: 1}}>
            NeoSchola
          </span>
          <span
            style={{
              fontSize: isPortrait ? 26 : 30,
              fontWeight: 800,
              color: '#FAF3DF',
              background: '#3B82F6',
              padding: isPortrait ? '6px 16px' : '7px 18px',
              borderRadius: 999,
            }}
          >
            v1.0.0
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: isPortrait ? 'column' : 'row',
            alignItems: 'center',
            gap: isPortrait ? 8 : 16,
            padding: isPortrait ? '18px 34px' : '14px 28px',
            borderRadius: isPortrait ? 28 : 999,
            background: 'rgba(250, 243, 223, 0.1)',
            border: '1px solid rgba(250, 243, 223, 0.2)',
            opacity: interpolate(ctaP, [0, 0.35], [0, 1], {extrapolateRight: 'clamp'}),
            transform: `translateY(${(1 - ctaP) * 14}px)`,
          }}
        >
          <span style={{fontSize: isPortrait ? 32 : 30, fontWeight: 700, color: '#FAF3DF'}}>neoschola.floc.site</span>
          {!isPortrait ? <span style={{color: 'rgba(255,255,255,0.35)', fontSize: 24}}>·</span> : null}
          <span style={{fontSize: isPortrait ? 24 : 26, fontWeight: 700, color: '#86EFAC'}}>Pilot Gratis 1 Bulan</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
