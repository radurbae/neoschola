import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Animated,
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Role,
  LeaveStatus,
  InvoiceStatus,
  DayOfWeek,
  formatTanggalId,
  formatRupiah,
  type Announcement,
  type Schedule,
  type StaffAttendanceSummaryResponse,
  type LeaveRequest,
  type MessageThread,
  type Invoice,
} from "@neoschola/shared";
import {
  MiniTrendChart,
  UrgentAnnouncementBanner,
  Separator,
  Sheet,
  StateView,
  SpringPressable,
  StaggerItem,
  RollingNumber,
  MOTION,
  useReducedMotion,
  headingAria,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import { StudentImportSheet } from "./StudentImportSheet";
import { MasterDataSheet } from "./MasterDataSheet";
import {
  dismissAnnouncementId,
  getDismissedAnnouncementIds,
  pickHighlightAnnouncement,
} from "../../lib/announcements";
import {
  bento,
  breakpoints,
  layout,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
  shapes,
} from "../../theme/tokens";

interface StaffMetrics {
  studentCount: number;
  pendingLeaveCount: number;
  unreadMessageCount: number;
  waitingInvoiceCount: number;
}

const WEEKDAYS: { key: DayOfWeek; short: string; label: string }[] = [
  { key: DayOfWeek.SENIN, short: "SEN", label: "Senin" },
  { key: DayOfWeek.SELASA, short: "SEL", label: "Selasa" },
  { key: DayOfWeek.RABU, short: "RAB", label: "Rabu" },
  { key: DayOfWeek.KAMIS, short: "KAM", label: "Kamis" },
  { key: DayOfWeek.JUMAT, short: "JUM", label: "Jumat" },
];

const DAY_MAP: Record<number, DayOfWeek | "MINGGU"> = {
  0: "MINGGU",
  1: DayOfWeek.SENIN,
  2: DayOfWeek.SELASA,
  3: DayOfWeek.RABU,
  4: DayOfWeek.KAMIS,
  5: DayOfWeek.JUMAT,
  6: DayOfWeek.SABTU,
};

function getWibNow(): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + 7 * 3600000);
}

function getWibGreeting(wibHour: number): string {
  if (wibHour >= 4 && wibHour < 11) return "Selamat pagi";
  if (wibHour >= 11 && wibHour < 15) return "Selamat siang";
  if (wibHour >= 15 && wibHour < 18) return "Selamat sore";
  return "Selamat malam";
}

function toMinutes(timeStr: string): number {
  const [hStr, mStr] = (timeStr || "00:00").split(":");
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

function formatRoomLabel(room?: string | null): string {
  const cleaned = (room || "").trim().replace(/^(ruang\s+)+/i, "Ruang ");
  if (!cleaned) return "Ruang Kelas";
  return /^ruang\b/i.test(cleaned) ? cleaned : `Ruang ${cleaned}`;
}

function DesktopChecklistBox({ done }: { done: boolean }) {
  const reducedMotion = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const prevDoneRef = useRef(done);

  useEffect(() => {
    if (prevDoneRef.current === done) return;
    prevDoneRef.current = done;
    if (reducedMotion) {
      scaleAnim.setValue(1);
      return;
    }
    scaleAnim.setValue(0.88);
    const anim = Animated.spring(scaleAnim, {
      toValue: 1,
      ...MOTION.springGlide,
      useNativeDriver: Platform.OS !== "web",
    });
    anim.start();
    return () => anim.stop();
  }, [done, reducedMotion, scaleAnim]);

  return (
    <Animated.View
      style={[
        styles.checklistBox,
        done ? styles.checklistBoxDone : styles.checklistBoxTodo,
        { transform: [{ scale: scaleAnim }] },
      ]}
    >
      {done && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
    </Animated.View>
  );
}

export function StaffDashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const isWideDesktop = width >= 1040;

  const { user, unreadNotificationCount } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const [metrics, setMetrics] = useState<StaffMetrics>({
    studentCount: 0,
    pendingLeaveCount: 0,
    unreadMessageCount: 0,
    waitingInvoiceCount: 0,
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [waitingInvoices, setWaitingInvoices] = useState<Invoice[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [trendPeriod, setTrendPeriod] = useState<string>("1M");
  const [attendanceSummary, setAttendanceSummary] =
    useState<StaffAttendanceSummaryResponse | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [quickActionOpen, setQuickActionOpen] = useState<boolean>(false);
  const [importSheetOpen, setImportSheetOpen] = useState<boolean>(false);
  const [masterSheetOpen, setMasterSheetOpen] = useState<boolean>(false);

  useEffect(() => {
    setDismissedIds(getDismissedAnnouncementIds(user?.id));
  }, [user?.id]);

  const fetchMetrics = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const [
          studentsRes,
          leaveRes,
          threadsRes,
          invoicesRes,
          announcementsRes,
          summaryRes,
          schedulesRes,
        ] = await Promise.all([
          api.getStudents().catch(() => ({ students: [] })),
          api.getLeaveRequests().catch(() => ({ items: [] })),
          api.getThreads().catch(() => ({ threads: [] })),
          isAdmin
            ? api.getInvoices().catch(() => ({ invoices: [] }))
            : Promise.resolve({ invoices: [] }),
          api.getAnnouncements().catch(() => ({ announcements: [] })),
          api.getAttendanceSummary().catch(() => null),
          !isAdmin
            ? api.getSchedule().catch(() => ({ schedules: [] }))
            : Promise.resolve({ schedules: [] }),
        ]);

        const allLeaves = leaveRes.items || [];
        const allThreads = threadsRes.threads || [];
        const pendingLeaves = allLeaves.filter(
          (item) => item.status === LeaveStatus.PENDING
        ).length;

        const unreadMessages = allThreads.reduce(
          (acc, thread) => acc + (thread.unread_count || 0),
          0
        );

        const waitingInvList = (invoicesRes.invoices || []).filter(
          (inv) => inv.status === InvoiceStatus.WAITING_VERIFICATION
        );

        setMetrics({
          studentCount: (studentsRes.students || []).length,
          pendingLeaveCount: pendingLeaves,
          unreadMessageCount: unreadMessages,
          waitingInvoiceCount: waitingInvList.length,
        });
        setLeaveRequests(allLeaves);
        setThreads(allThreads);
        setWaitingInvoices(waitingInvList);
        setAnnouncements(announcementsRes.announcements || []);
        setAttendanceSummary(summaryRes);
        setSchedules(schedulesRes.schedules || []);
      } catch (err: any) {
        setErrorMessage(
          err?.message || "Gagal memuat ringkasan data staf. Silakan coba kembali."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    if (!user) return;
    fetchMetrics();
  }, [user, fetchMetrics]);

  const loadDashboard = useCallback(() => {
    fetchMetrics(true);
  }, [fetchMetrics]);

  const wibNow = getWibNow();
  const wibMinutesNow = wibNow.getHours() * 60 + wibNow.getMinutes();
  const todayDay = DAY_MAP[wibNow.getDay()] || DayOfWeek.SENIN;
  const isWeekend = todayDay === DayOfWeek.SABTU || todayDay === "MINGGU";
  const hariIni = formatTanggalId(new Date().toISOString(), { includeDay: true });
  const firstName = (user?.name || "Staf").trim().split(/\s+/)[0];
  const greetingTitle = `${getWibGreeting(wibNow.getHours())}, ${firstName}`;

  const sortedByStart = (list: Schedule[]) =>
    [...list].sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));

  const todaySchedules = sortedByStart(
    schedules.filter((s) => s.day_of_week === todayDay)
  );
  const mondaySchedules = sortedByStart(
    schedules.filter((s) => s.day_of_week === DayOfWeek.SENIN)
  );

  const liveSchedule = todaySchedules.find(
    (s) =>
      toMinutes(s.start_time) <= wibMinutesNow &&
      wibMinutesNow <= toMinutes(s.end_time)
  );
  const nextTodaySchedule = todaySchedules.find(
    (s) => toMinutes(s.start_time) > wibMinutesNow
  );
  const focusSchedule =
    liveSchedule ||
    nextTodaySchedule ||
    (isWeekend ? mondaySchedules[0] : null) ||
    mondaySchedules[0] ||
    schedules[0] ||
    null;

  const focusBadgeLabel = liveSchedule
    ? "LIVE"
    : nextTodaySchedule
    ? "Berikutnya"
    : isWeekend && mondaySchedules.length > 0
    ? "Senin Terdekat"
    : "Sesi Berikutnya";

  const highlightAnnouncement = pickHighlightAnnouncement(
    announcements,
    dismissedIds
  );

  // Perlu Perhatian: pending leaves + unread threads
  const pendingLeaveItems = leaveRequests.filter(
    (item) => item.status === LeaveStatus.PENDING
  );
  const unreadThreadItems = threads.filter(
    (thread) => (thread.unread_count ?? 0) > 0
  );

  const attentionItems = [
    ...pendingLeaveItems.slice(0, 3).map((item) => ({
      id: `leave-${item.id}`,
      name: item.student_name || "Siswa",
      detail: item.reason || "Pengajuan izin menunggu tinjauan",
      badge: "Menunggu",
      tone: "warning" as const,
      onPress: () => router.push("/(staff)/izin" as any),
    })),
    ...unreadThreadItems.slice(0, 3).map((thread) => ({
      id: `thread-${thread.id}`,
      name: thread.student_name || thread.guardian_name || "Wali Murid",
      detail: thread.last_message || thread.subject,
      badge: "Pesan Baru",
      tone: "info" as const,
      onPress: () => router.push(`/(staff)/chat/${thread.id}` as any),
    })),
  ].slice(0, 4);

  // Checklist Hari Ini
  const isAttendanceRecorded = (attendanceSummary?.today?.recorded ?? 0) > 0;
  const checklistItems = [
    {
      id: "check-attendance",
      label: "Input presensi hari ini",
      done: isAttendanceRecorded,
      onPress: () => router.push("/(staff)/presensi" as any),
    },
    {
      id: "check-leaves",
      label:
        metrics.pendingLeaveCount > 0
          ? `Tinjau ${metrics.pendingLeaveCount} pengajuan izin`
          : "Tinjau pengajuan izin",
      done: metrics.pendingLeaveCount === 0,
      onPress: () => router.push("/(staff)/izin" as any),
    },
    isAdmin
      ? {
          id: "check-invoices",
          label:
            metrics.waitingInvoiceCount > 0
              ? `Verifikasi ${metrics.waitingInvoiceCount} SPP`
              : "Verifikasi pembayaran SPP",
          done: metrics.waitingInvoiceCount === 0,
          onPress: () => router.push("/(staff)/keuangan" as any),
        }
      : {
          id: "check-messages",
          label:
            metrics.unreadMessageCount > 0
              ? `Balas ${metrics.unreadMessageCount} pesan wali`
              : "Balas pesan wali",
          done: metrics.unreadMessageCount === 0,
          onPress: () => router.push("/(staff)/pesan" as any),
        },
  ];

  const doneChecklistCount = checklistItems.filter((item) => item.done).length;

  const totalQueueCount =
    metrics.pendingLeaveCount +
    metrics.unreadMessageCount +
    (isAdmin ? metrics.waitingInvoiceCount : 0);

  const todaySummary = attendanceSummary?.today;

  return (
    <View style={[styles.container, isTablet && styles.containerDesktop]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: isTablet ? 16 : 8,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
            gap: layout.bentoGap,
          },
          isTablet && styles.scrollContentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchMetrics(true)}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Header: Sapaan Personal + Quick Action + Buat */}
        {isTablet ? (
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleCol}>
              <Text
                {...headingAria(1)}
                style={styles.headerGreeting}
                numberOfLines={1}
              >
                {greetingTitle}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {hariIni}
              </Text>
            </View>

            <View style={styles.headerUtilityGroup}>
              {isAdmin && (
                <SpringPressable
                  onPress={() => setImportSheetOpen(true)}
                  style={styles.secondaryActionPill}
                  accessibilityRole="button"
                  accessibilityLabel="Impor master siswa dari file Excel"
                >
                  <Ionicons
                    name="cloud-upload-outline"
                    size={16}
                    color={shadcn.foreground}
                  />
                  <Text style={styles.secondaryActionText}>Impor Siswa</Text>
                </SpringPressable>
              )}

              <SpringPressable
                onPress={() => setQuickActionOpen(true)}
                style={styles.quickCreatePill}
                accessibilityRole="button"
                accessibilityLabel="Buka menu aksi cepat buat"
              >
                <Ionicons
                  name="add"
                  size={16}
                  color={bento.obsidianForeground}
                />
                <Text style={styles.quickCreateText}>Buat</Text>
              </SpringPressable>

              <SpringPressable
                onPress={() => router.push("/notifications")}
                style={styles.utilityIconButton}
                accessibilityRole="button"
                accessibilityLabel="Notifikasi"
              >
                <Ionicons
                  name="notifications-outline"
                  size={20}
                  color={shadcn.foreground}
                />
                {unreadNotificationCount > 0 && (
                  <View style={styles.notificationDot} />
                )}
              </SpringPressable>
            </View>
          </View>
        ) : (
          <View style={styles.headerMobileStack}>
            <View style={styles.headerMobileUtilityBar}>
              <View style={styles.headerMobileLeftActions}>
                <SpringPressable
                  onPress={() => setQuickActionOpen(true)}
                  style={styles.quickCreatePill}
                  accessibilityRole="button"
                  accessibilityLabel="Buka menu aksi cepat buat"
                >
                  <Ionicons
                    name="add"
                    size={16}
                    color={bento.obsidianForeground}
                  />
                  <Text style={styles.quickCreateText}>Buat</Text>
                </SpringPressable>

                {isAdmin && (
                  <SpringPressable
                    onPress={() => setImportSheetOpen(true)}
                    style={styles.secondaryActionPill}
                    accessibilityRole="button"
                    accessibilityLabel="Impor master siswa dari file Excel"
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color={shadcn.foreground}
                    />
                    <Text style={styles.secondaryActionText}>Impor Siswa</Text>
                  </SpringPressable>
                )}
              </View>

              <View style={styles.headerMobileRightIcons}>
                <SpringPressable
                  onPress={() =>
                    router.push("/(staff)/pengumuman" as any)
                  }
                  style={styles.utilityIconButton}
                  accessibilityRole="button"
                  accessibilityLabel="Pengumuman sekolah"
                >
                  <Ionicons
                    name="megaphone-outline"
                    size={20}
                    color={shadcn.foreground}
                  />
                </SpringPressable>

                <SpringPressable
                  onPress={() => router.push("/notifications")}
                  style={styles.utilityIconButton}
                  accessibilityRole="button"
                  accessibilityLabel="Notifikasi"
                >
                  <Ionicons
                    name="notifications-outline"
                    size={20}
                    color={shadcn.foreground}
                  />
                  {unreadNotificationCount > 0 && (
                    <View style={styles.notificationDot} />
                  )}
                </SpringPressable>
              </View>
            </View>

            <View style={styles.headerMobileGreetingBlock}>
              <Text
                {...headingAria(1)}
                style={styles.headerGreeting}
                numberOfLines={1}
              >
                {greetingTitle}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {hariIni}
              </Text>
            </View>
          </View>
        )}

        {loading && !refreshing ? (
          <StateView
            type="loading"
            message="Memuat ringkasan metrik sekolah..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Kendala Memuat Metrik"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchMetrics()}
          />
        ) : (
          <View style={styles.bentoContent}>
            {highlightAnnouncement && (
              <UrgentAnnouncementBanner
                title={highlightAnnouncement.title}
                content={highlightAnnouncement.content}
                category={highlightAnnouncement.category}
                isUrgent={highlightAnnouncement.category === "DARURAT"}
                dateLabel={formatTanggalId(highlightAnnouncement.created_at, {
                  shortMonth: true,
                })}
                onPress={() => router.push("/(staff)/pengumuman" as any)}
                onDismiss={() =>
                  setDismissedIds(
                    dismissAnnouncementId(highlightAnnouncement.id, user?.id)
                  )
                }
              />
            )}

            <StaggerItem index={0}>
              <View
                style={
                  isWideDesktop
                    ? styles.topRowTablet
                    : isTablet
                    ? styles.topRowMediumTablet
                    : styles.topRowMobile
                }
              >
                <View
                  style={[
                    styles.focusCard,
                    isWideDesktop
                      ? styles.topColFocus
                      : isTablet
                      ? styles.topColMediumHalf
                      : styles.colMobile,
                  ]}
                >
                  {isAdmin ? (
                    <>
                      <View style={styles.focusHeaderRow}>
                        <View style={styles.focusBadge}>
                          <Text style={styles.focusBadgeText}>
                            Verifikasi SPP
                          </Text>
                        </View>
                        <Ionicons
                          name="wallet-outline"
                          size={18}
                          color={bento.obsidianMuted}
                        />
                      </View>
                      <View style={styles.focusMainBody}>
                        <RollingNumber
                          value={String(metrics.waitingInvoiceCount)}
                          style={styles.focusMetricBig}
                        />
                        <Text style={styles.focusSubtext}>
                          {metrics.waitingInvoiceCount > 0
                            ? "Tagihan menunggu verifikasi bukti bayar"
                            : "Semua bukti bayar sudah terverifikasi"}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => router.push("/(staff)/keuangan" as any)}
                        style={styles.focusCtaButton}
                        accessibilityRole="button"
                        accessibilityLabel="Verifikasi SPP sekarang"
                      >
                        <Text style={styles.focusCtaText}>Verifikasi SPP</Text>
                      </SpringPressable>
                    </>
                  ) : (
                    <>
                      <View style={styles.focusHeaderRow}>
                        <View
                          style={[
                            styles.focusBadge,
                            liveSchedule && styles.focusBadgeLive,
                          ]}
                        >
                          {Boolean(liveSchedule) && (
                            <View style={styles.liveDot} />
                          )}
                          <Text
                            style={[
                              styles.focusBadgeText,
                              liveSchedule && styles.focusBadgeTextLive,
                            ]}
                          >
                            {focusBadgeLabel}
                          </Text>
                        </View>
                        <Ionicons
                          name="time-outline"
                          size={18}
                          color={bento.obsidianMuted}
                        />
                      </View>
                      <View style={styles.focusMainBody}>
                        <Text style={styles.focusSubjectTitle} numberOfLines={2}>
                          {focusSchedule
                            ? focusSchedule.subject
                            : "Belum Ada Jadwal"}
                        </Text>
                        <Text style={styles.focusSubtext} numberOfLines={2}>
                          {focusSchedule
                            ? `${formatRoomLabel(focusSchedule.room)} · ${focusSchedule.start_time} - ${focusSchedule.end_time} WIB`
                            : "Siap mencatat kehadiran harian rombel."}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => router.push("/(staff)/presensi" as any)}
                        style={styles.focusCtaButton}
                        accessibilityRole="button"
                        accessibilityLabel="Mulai presensi kelas"
                      >
                        <Text style={styles.focusCtaText}>Mulai Presensi</Text>
                      </SpringPressable>
                    </>
                  )}
                </View>

                <View
                  style={[
                    styles.attendanceSummaryCard,
                    isWideDesktop
                      ? styles.topColChart
                      : isTablet
                      ? styles.topColMediumHalf
                      : styles.colMobile,
                  ]}
                >
                  {(() => {
                    const staffPeriodKey = (
                      trendPeriod === "1B" ? "1B" : "1M"
                    ) as "1M" | "1B";
                    const activeTrend =
                      attendanceSummary?.periods?.[staffPeriodKey] ?? null;
                    const hasToday = (todaySummary?.recorded ?? 0) > 0;
                    const heroValue =
                      staffPeriodKey === "1M" &&
                      hasToday &&
                      todaySummary?.percentage !== null &&
                      todaySummary?.percentage !== undefined
                        ? `${todaySummary.percentage}%`
                        : activeTrend && activeTrend.total_records > 0
                        ? `${activeTrend.percentage}%`
                        : "-";
                    const heroLabel =
                      staffPeriodKey === "1M"
                        ? hasToday
                          ? "Kehadiran Hari Ini"
                          : "Kehadiran 1 Minggu"
                        : "Kehadiran 1 Bulan";
                    const calloutText = hasToday
                      ? `${todaySummary?.hadir ?? 0} hadir`
                      : activeTrend?.callout || "Belum ada data";
                    const points = activeTrend?.points ?? [];

                    return (
                      <>
                        <MiniTrendChart
                          heroValue={heroValue}
                          heroLabel={heroLabel}
                          calloutText={calloutText}
                          points={points}
                          periods={[
                            { key: "1M", label: "1 Minggu" },
                            { key: "1B", label: "1 Bulan" },
                          ]}
                          activePeriod={trendPeriod}
                          onPeriodChange={setTrendPeriod}
                          style={styles.compactTrendChart}
                        />
                        <View style={styles.breakdownStrip}>
                          {hasToday ? (
                            <>
                              <Text style={styles.breakdownItem}>
                                Hadir {todaySummary?.hadir ?? 0}
                              </Text>
                              <Text style={styles.breakdownDivider}>·</Text>
                              <Text style={styles.breakdownItem}>
                                Sakit {todaySummary?.sakit ?? 0}
                              </Text>
                              <Text style={styles.breakdownDivider}>·</Text>
                              <Text style={styles.breakdownItem}>
                                Izin/Alpa{" "}
                                {(todaySummary?.izin ?? 0) +
                                  (todaySummary?.alpa ?? 0)}
                              </Text>
                            </>
                          ) : (
                            <Text style={styles.breakdownItem}>
                              Hari ini belum diinput · {metrics.studentCount} siswa terpantau
                            </Text>
                          )}
                        </View>
                      </>
                    );
                  })()}
                </View>

                <View
                  style={[
                    styles.queueCard,
                    isWideDesktop
                      ? styles.topColQueue
                      : isTablet
                      ? styles.topColMediumFull
                      : styles.colMobile,
                  ]}
                >
                  <View style={styles.queueHeader}>
                    <View>
                      <RollingNumber
                        value={String(totalQueueCount)}
                        style={styles.queueMetricBig}
                      />
                      <Text style={styles.queueLabel}>Antrean Kerja</Text>
                    </View>
                    <View style={styles.queueIconBox}>
                      <Ionicons
                        name="layers-outline"
                        size={18}
                        color={bento.lavenderText}
                      />
                    </View>
                  </View>

                  <View style={styles.queueRowsList}>
                    <SpringPressable
                      onPress={() => router.push("/(staff)/izin" as any)}
                      style={styles.queueRowItem}
                      accessibilityRole="button"
                      accessibilityLabel={`Antrean izin: ${metrics.pendingLeaveCount}`}
                    >
                      <Text style={styles.queueRowText}>Izin Menunggu</Text>
                      <View style={styles.queueRowRight}>
                        <Text style={styles.queueRowCount}>
                          {metrics.pendingLeaveCount}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={14}
                          color={bento.lavenderText}
                        />
                      </View>
                    </SpringPressable>

                    <SpringPressable
                      onPress={() => router.push("/(staff)/pesan" as any)}
                      style={styles.queueRowItem}
                      accessibilityRole="button"
                      accessibilityLabel={`Pesan wali: ${metrics.unreadMessageCount}`}
                    >
                      <Text style={styles.queueRowText}>Pesan Wali</Text>
                      <View style={styles.queueRowRight}>
                        <Text style={styles.queueRowCount}>
                          {metrics.unreadMessageCount}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={14}
                          color={bento.lavenderText}
                        />
                      </View>
                    </SpringPressable>

                    {isAdmin && (
                      <SpringPressable
                        onPress={() => router.push("/(staff)/keuangan" as any)}
                        style={styles.queueRowItem}
                        accessibilityRole="button"
                        accessibilityLabel={`Verifikasi SPP: ${metrics.waitingInvoiceCount}`}
                      >
                        <Text style={styles.queueRowText}>Verifikasi SPP</Text>
                        <View style={styles.queueRowRight}>
                          <Text style={styles.queueRowCount}>
                            {metrics.waitingInvoiceCount}
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={14}
                            color={bento.lavenderText}
                          />
                        </View>
                      </SpringPressable>
                    )}
                  </View>
                </View>
              </View>
            </StaggerItem>

            <StaggerItem index={1}>
              <View
                style={
                  isWideDesktop ? styles.middleRowTablet : styles.middleRowMobile
                }
              >
                <View
                  style={
                    isWideDesktop ? styles.middleColLeft : styles.middleColMobile
                  }
                >
                  {isAdmin ? (
                    <View style={styles.sectionBlock}>
                      <View style={styles.sectionHeaderRow}>
                        <Text
                          {...headingAria(2)}
                          style={styles.sectionHeading}
                        >
                          Antrean Verifikasi SPP
                        </Text>
                        <SpringPressable
                          onPress={() =>
                            router.push("/(staff)/keuangan" as any)
                          }
                          style={styles.sectionLinkButton}
                          accessibilityRole="button"
                          accessibilityLabel="Buka semua tagihan"
                        >
                          <Text style={styles.sectionLinkText}>Lihat Semua</Text>
                        </SpringPressable>
                      </View>

                      <View
                        style={[
                          styles.surfaceCard,
                          isTablet && styles.surfaceCardDesktop,
                        ]}
                      >
                        {waitingInvoices.length === 0 ? (
                          <View style={styles.emptyCardState}>
                            <Text style={styles.emptyCardText}>
                              Tidak ada tagihan menunggu verifikasi saat ini.
                            </Text>
                          </View>
                        ) : (
                          waitingInvoices.slice(0, 5).map((inv, idx) => (
                            <React.Fragment key={inv.id}>
                              {idx > 0 && <Separator />}
                              <SpringPressable
                                onPress={() =>
                                  router.push("/(staff)/keuangan" as any)
                                }
                                style={styles.attentionRow}
                                accessibilityRole="button"
                                accessibilityLabel={`Verifikasi tagihan ${inv.title}`}
                              >
                                <View style={styles.attentionTextCol}>
                                  <Text
                                    style={styles.attentionTitle}
                                    numberOfLines={1}
                                  >
                                    {inv.student_name || "Siswa"} · {inv.title}
                                  </Text>
                                  <Text
                                    style={styles.attentionSubtitle}
                                    numberOfLines={1}
                                  >
                                    {formatRupiah(inv.amount)} · Jatuh tempo{" "}
                                    {formatTanggalId(inv.due_date, {
                                      shortMonth: true,
                                    })}
                                  </Text>
                                </View>
                                <View style={styles.warningPill}>
                                  <Text style={styles.warningPillText}>
                                    Verifikasi
                                  </Text>
                                </View>
                              </SpringPressable>
                            </React.Fragment>
                          ))
                        )}
                      </View>
                    </View>
                  ) : (
                    <View style={styles.sectionBlock}>
                      <View style={styles.sectionHeaderRow}>
                        <Text
                          {...headingAria(2)}
                          style={styles.sectionHeading}
                        >
                          Pekan Ini
                        </Text>
                        <Text style={styles.sectionMetaText}>
                          Senin - Jumat
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.surfaceCard,
                          isTablet && styles.surfaceCardDesktop,
                        ]}
                      >
                        {schedules.length === 0 ? (
                          <View style={styles.emptyCardState}>
                            <Text style={styles.emptyCardText}>
                              Belum ada jadwal mengajar tercatat.
                            </Text>
                          </View>
                        ) : isTablet ? (
                          <View style={styles.weekGridRow}>
                            {WEEKDAYS.map((day) => {
                              const daySlots = sortedByStart(
                                schedules.filter(
                                  (s) => s.day_of_week === day.key
                                )
                              );
                              const isTodayCol = day.key === todayDay;

                              return (
                                <View
                                  key={day.key}
                                  style={styles.weekDayColumn}
                                >
                                  <View
                                    style={[
                                      styles.weekDayHeader,
                                      isTodayCol && styles.weekDayHeaderActive,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.weekDayHeaderText,
                                        isTodayCol &&
                                          styles.weekDayHeaderTextActive,
                                      ]}
                                    >
                                      {day.short}
                                    </Text>
                                  </View>

                                  {daySlots.length === 0 ? (
                                    <View style={styles.weekSlotEmpty}>
                                      <Text style={styles.weekSlotEmptyText}>
                                        Kosong
                                      </Text>
                                    </View>
                                  ) : (
                                    daySlots.map((slot) => {
                                      const isActiveSlot =
                                        isTodayCol &&
                                        toMinutes(slot.start_time) <=
                                          wibMinutesNow &&
                                        wibMinutesNow <=
                                          toMinutes(slot.end_time);

                                      return (
                                        <SpringPressable
                                          key={slot.id}
                                          onPress={() =>
                                            router.push(
                                              "/(staff)/presensi" as any
                                            )
                                          }
                                          style={[
                                            styles.weekSlotCard,
                                            isActiveSlot &&
                                              styles.weekSlotCardActive,
                                          ]}
                                          accessibilityRole="button"
                                          accessibilityLabel={`${day.label} ${slot.start_time} ${slot.subject} ${formatRoomLabel(slot.room)}`}
                                        >
                                          <Text
                                            style={[
                                              styles.weekSlotTime,
                                              isActiveSlot &&
                                                styles.weekSlotTextActiveMuted,
                                            ]}
                                            numberOfLines={1}
                                          >
                                            {slot.start_time}
                                          </Text>
                                          <Text
                                            style={[
                                              styles.weekSlotSubject,
                                              isActiveSlot &&
                                                styles.weekSlotTextActive,
                                            ]}
                                            numberOfLines={2}
                                          >
                                            {slot.subject}
                                          </Text>
                                          <Text
                                            style={[
                                              styles.weekSlotRoom,
                                              isActiveSlot &&
                                                styles.weekSlotTextActiveMuted,
                                            ]}
                                            numberOfLines={1}
                                          >
                                            {formatRoomLabel(slot.room)}
                                          </Text>
                                        </SpringPressable>
                                      );
                                    })
                                  )}
                                </View>
                              );
                            })}
                          </View>
                        ) : (
                          <View style={styles.weekMobileList}>
                            {WEEKDAYS.map((day, idx) => {
                              const daySlots = sortedByStart(
                                schedules.filter(
                                  (s) => s.day_of_week === day.key
                                )
                              );
                              const isTodayCol = day.key === todayDay;

                              return (
                                <React.Fragment key={day.key}>
                                  {idx > 0 && <Separator />}
                                  <View style={styles.weekMobileRow}>
                                    <View
                                      style={[
                                        styles.weekMobileDayPill,
                                        isTodayCol &&
                                          styles.weekDayHeaderActive,
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.weekDayHeaderText,
                                          isTodayCol &&
                                            styles.weekDayHeaderTextActive,
                                        ]}
                                      >
                                        {day.short}
                                      </Text>
                                    </View>
                                    <View style={styles.weekMobileSlotsCol}>
                                      {daySlots.length === 0 ? (
                                        <Text style={styles.weekSlotEmptyText}>
                                          Tidak ada sesi
                                        </Text>
                                      ) : (
                                        daySlots.map((slot) => {
                                          const isActiveSlot =
                                            isTodayCol &&
                                            toMinutes(slot.start_time) <=
                                              wibMinutesNow &&
                                            wibMinutesNow <=
                                              toMinutes(slot.end_time);

                                          return (
                                            <SpringPressable
                                              key={slot.id}
                                              onPress={() =>
                                                router.push(
                                                  "/(staff)/presensi" as any
                                                )
                                              }
                                              style={[
                                                styles.weekMobileSlotCard,
                                                isActiveSlot &&
                                                  styles.weekSlotCardActive,
                                              ]}
                                              accessibilityRole="button"
                                              accessibilityLabel={`${day.label} ${slot.start_time} ${slot.subject}`}
                                            >
                                              <Text
                                                style={[
                                                  styles.weekSlotSubject,
                                                  isActiveSlot &&
                                                    styles.weekSlotTextActive,
                                                ]}
                                                numberOfLines={1}
                                              >
                                                {slot.subject}
                                              </Text>
                                              <Text
                                                style={[
                                                  styles.weekSlotTime,
                                                  isActiveSlot &&
                                                    styles.weekSlotTextActiveMuted,
                                                ]}
                                              >
                                                {slot.start_time} · {formatRoomLabel(slot.room)}
                                              </Text>
                                            </SpringPressable>
                                          );
                                        })
                                      )}
                                    </View>
                                  </View>
                                </React.Fragment>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    </View>
                  )}
                </View>

                {/* Kanan: Perlu Perhatian + Checklist Hari Ini */}
                <View
                  style={
                    isWideDesktop ? styles.middleColRight : styles.middleColMobile
                  }
                >
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <Text
                        {...headingAria(2)}
                        style={styles.sectionHeading}
                      >
                        Perlu Perhatian
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.surfaceCard,
                        isTablet && styles.surfaceCardDesktop,
                      ]}
                    >
                      {attentionItems.length === 0 ? (
                        <View style={styles.emptyCardState}>
                          <Text style={styles.emptyCardText}>
                            Semua pengajuan izin dan pesan wali sudah tertangani.
                          </Text>
                        </View>
                      ) : (
                        attentionItems.map((item, idx) => (
                          <React.Fragment key={item.id}>
                            {idx > 0 && <Separator />}
                            <SpringPressable
                              onPress={item.onPress}
                              style={styles.attentionRow}
                              accessibilityRole="button"
                              accessibilityLabel={`${item.name}: ${item.badge}`}
                            >
                              <View style={styles.attentionTextCol}>
                                <Text
                                  style={styles.attentionTitle}
                                  numberOfLines={1}
                                >
                                  {item.name}
                                </Text>
                                <Text
                                  style={styles.attentionSubtitle}
                                  numberOfLines={1}
                                >
                                  {item.detail}
                                </Text>
                              </View>
                              <View
                                style={
                                  item.tone === "warning"
                                    ? styles.warningPill
                                    : styles.infoPill
                                }
                              >
                                <Text
                                  style={
                                    item.tone === "warning"
                                      ? styles.warningPillText
                                      : styles.infoPillText
                                  }
                                >
                                  {item.badge}
                                </Text>
                              </View>
                            </SpringPressable>
                          </React.Fragment>
                        ))
                      )}
                    </View>
                  </View>

                  <View style={styles.sectionBlock}>
                    {isTablet ? (
                      <View style={styles.checklistTray}>
                        <View style={styles.checklistTrayHeader}>
                          <Text
                            {...headingAria(2)}
                            style={styles.sectionHeading}
                          >
                            Checklist Hari Ini
                          </Text>
                          <RollingNumber
                            value={`${doneChecklistCount} dari ${checklistItems.length} selesai`}
                            style={styles.checklistProgressText}
                          />
                        </View>

                        {checklistItems.map((item) => (
                          <SpringPressable
                            key={item.id}
                            onPress={item.onPress}
                            style={styles.checklistInnerCard}
                            accessibilityRole="button"
                            accessibilityState={{ checked: item.done }}
                            accessibilityLabel={item.label}
                          >
                            <DesktopChecklistBox done={item.done} />
                            <Text
                              style={[
                                styles.checklistText,
                                item.done && styles.checklistTextDoneDesktop,
                              ]}
                              numberOfLines={1}
                            >
                              {item.label}
                            </Text>
                            <Ionicons
                              name="chevron-forward"
                              size={16}
                              color="#52525B"
                            />
                          </SpringPressable>
                        ))}
                      </View>
                    ) : (
                      <>
                        <View style={styles.sectionHeaderRow}>
                          <Text
                            {...headingAria(2)}
                            style={styles.sectionHeading}
                          >
                            Checklist Hari Ini
                          </Text>
                        </View>

                        <View style={styles.surfaceCard}>
                          {checklistItems.map((item, idx) => (
                            <React.Fragment key={item.id}>
                              {idx > 0 && <Separator />}
                              <SpringPressable
                                onPress={item.onPress}
                                style={styles.checklistRow}
                                accessibilityRole="button"
                                accessibilityLabel={item.label}
                              >
                                <Ionicons
                                  name={
                                    item.done
                                      ? "checkmark-circle"
                                      : "ellipse-outline"
                                  }
                                  size={20}
                                  color={
                                    item.done
                                      ? bento.mintText
                                      : shadcn.mutedForeground
                                  }
                                />
                                <Text
                                  style={[
                                    styles.checklistText,
                                    item.done && styles.checklistTextDone,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {item.label}
                                </Text>
                                <Ionicons
                                  name="chevron-forward"
                                  size={16}
                                  color={shadcn.mutedForeground}
                                />
                              </SpringPressable>
                            </React.Fragment>
                          ))}
                        </View>
                      </>
                    )}
                  </View>
                </View>
              </View>
            </StaggerItem>
          </View>
        )}
      </ScrollView>

      {/* Sheet Aksi Cepat (+ Buat) */}
      <Sheet
        visible={quickActionOpen}
        onClose={() => setQuickActionOpen(false)}
        title="Aksi Cepat"
      >
        <View style={styles.quickSheetList}>
          <SpringPressable
            onPress={() => {
              setQuickActionOpen(false);
              router.push("/(staff)/presensi" as any);
            }}
            style={styles.quickSheetItem}
            accessibilityRole="button"
            accessibilityLabel="Input presensi kelas"
          >
            <View
              style={[styles.quickSheetIcon, { backgroundColor: bento.mint }]}
            >
              <Ionicons
                name="calendar-outline"
                size={20}
                color={bento.mintText}
              />
            </View>
            <View style={styles.quickSheetTextCol}>
              <Text style={styles.quickSheetTitle}>Input Presensi</Text>
              <Text style={styles.quickSheetSub}>
                Catat kehadiran harian siswa di rombel
              </Text>
            </View>
          </SpringPressable>

          <SpringPressable
            onPress={() => {
              setQuickActionOpen(false);
              router.push("/(staff)/pengumuman" as any);
            }}
            style={styles.quickSheetItem}
            accessibilityRole="button"
            accessibilityLabel="Buat pengumuman sekolah"
          >
            <View
              style={[
                styles.quickSheetIcon,
                { backgroundColor: bento.iceBlue },
              ]}
            >
              <Ionicons
                name="megaphone-outline"
                size={20}
                color={bento.iceBlueText}
              />
            </View>
            <View style={styles.quickSheetTextCol}>
              <Text style={styles.quickSheetTitle}>Buat Pengumuman</Text>
              <Text style={styles.quickSheetSub}>
                Siarkan informasi resmi untuk wali murid
              </Text>
            </View>
          </SpringPressable>

          <SpringPressable
            onPress={() => {
              setQuickActionOpen(false);
              router.push("/(staff)/keuangan" as any);
            }}
            style={styles.quickSheetItem}
            accessibilityRole="button"
            accessibilityLabel={
              isAdmin ? "Kelola tagihan SPP" : "Kelola tugas dan nilai"
            }
          >
            <View
              style={[
                styles.quickSheetIcon,
                { backgroundColor: bento.lavender },
              ]}
            >
              <Ionicons
                name={isAdmin ? "wallet-outline" : "school-outline"}
                size={20}
                color={bento.lavenderText}
              />
            </View>
            <View style={styles.quickSheetTextCol}>
              <Text style={styles.quickSheetTitle}>
                {isAdmin ? "Buat / Verifikasi Tagihan" : "Buat Tugas / Nilai"}
              </Text>
              <Text style={styles.quickSheetSub}>
                {isAdmin
                  ? "Terbitkan tagihan atau cek bukti bayar"
                  : "Tambah PR atau catatan asesmen siswa"}
              </Text>
            </View>
          </SpringPressable>

          {isAdmin && (
            <>
              <SpringPressable
                onPress={() => {
                  setQuickActionOpen(false);
                  setImportSheetOpen(true);
                }}
                style={styles.quickSheetItem}
                accessibilityRole="button"
                accessibilityLabel="Impor siswa dari Excel"
              >
                <View
                  style={[
                    styles.quickSheetIcon,
                    { backgroundColor: bento.butter },
                  ]}
                >
                  <Ionicons
                    name="cloud-upload-outline"
                    size={20}
                    color={bento.butterText}
                  />
                </View>
                <View style={styles.quickSheetTextCol}>
                  <Text style={styles.quickSheetTitle}>Impor Siswa (.xlsx)</Text>
                  <Text style={styles.quickSheetSub}>
                    Tambah siswa dan akun wali secara massal via template Excel
                  </Text>
                </View>
              </SpringPressable>

              <SpringPressable
                onPress={() => {
                  setQuickActionOpen(false);
                  setMasterSheetOpen(true);
                }}
                style={styles.quickSheetItem}
                accessibilityRole="button"
                accessibilityLabel="Kelola master data kelas, guru, dan jadwal"
              >
                <View
                  style={[
                    styles.quickSheetIcon,
                    { backgroundColor: bento.mint },
                  ]}
                >
                  <Ionicons
                    name="library-outline"
                    size={20}
                    color={bento.mintText}
                  />
                </View>
                <View style={styles.quickSheetTextCol}>
                  <Text style={styles.quickSheetTitle}>
                    Master Data (Kelas, Guru & Jadwal)
                  </Text>
                  <Text style={styles.quickSheetSub}>
                    Atur rombel, akun guru, jadwal pelajaran, dan unduh kredensial
                  </Text>
                </View>
              </SpringPressable>
            </>
          )}
        </View>
      </Sheet>

      {isAdmin && (
        <>
          <StudentImportSheet
            visible={importSheetOpen}
            onClose={() => setImportSheetOpen(false)}
            onImported={loadDashboard}
          />
          <MasterDataSheet
            visible={masterSheetOpen}
            onClose={() => setMasterSheetOpen(false)}
            onUpdated={loadDashboard}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: shadcn.background,
  },
  containerDesktop: {
    backgroundColor: "#F7F7F5",
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 1160,
    alignSelf: "center",
  },
  headerMobileStack: {
    gap: 10,
    paddingVertical: 4,
  },
  headerMobileUtilityBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  headerMobileRightIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flexShrink: 0,
  },
  headerMobileLeftActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flexShrink: 1,
  },
  secondaryActionPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  secondaryActionText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  headerMobileGreetingBlock: {
    gap: 2,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: 4,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerGreeting: {
    fontSize: typography.size.xl,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  headerUtilityGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: spacing.sm,
  },
  quickCreatePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  quickCreateText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  utilityIconButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notificationDot: {
    width: 8,
    height: 8,
    borderRadius: shapes.micro,
    backgroundColor: shadcn.destructive,
    position: "absolute",
    top: 10,
    right: 10,
  },
  bentoContent: {
    gap: layout.bentoGap,
  },
  topRowTablet: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 16,
  },
  topRowMediumTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 16,
  },
  topRowMobile: {
    flexDirection: "column",
    gap: layout.bentoGap,
  },
  topColFocus: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
  },
  topColChart: {
    flex: 1.2,
    minWidth: 0,
    overflow: "hidden",
  },
  topColQueue: {
    flex: 0.95,
    minWidth: 0,
    overflow: "hidden",
  },
  topColMediumHalf: {
    flexBasis: "47%",
    flexGrow: 1,
    minWidth: 0,
    overflow: "hidden",
  },
  topColMediumFull: {
    flexBasis: "100%",
    minWidth: 0,
    overflow: "hidden",
  },
  colMobile: {
    width: "100%",
  },
  focusCard: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    justifyContent: "space-between",
    gap: spacing.md,
  },
  focusHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  focusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.obsidianHover,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
  },
  focusBadgeLive: {
    backgroundColor: bento.mint,
    borderColor: bento.mint,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: shapes.micro,
    backgroundColor: bento.mintText,
  },
  focusBadgeText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  focusBadgeTextLive: {
    color: bento.mintText,
  },
  focusMainBody: {
    gap: 4,
  },
  focusMetricBig: {
    fontSize: 34,
    lineHeight: 40,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.obsidianForeground,
  },
  focusSubjectTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.snug,
  },
  focusSubtext: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  focusCtaButton: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  focusCtaText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  attendanceSummaryCard: {
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xxl,
    overflow: "hidden",
    justifyContent: "space-between",
  },
  compactTrendChart: {
    borderRadius: 0,
    minHeight: 0,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: spacing.sm,
  },
  breakdownStrip: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  breakdownItem: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    color: bento.pastelMutedText,
  },
  breakdownDivider: {
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
  queueCard: {
    backgroundColor: bento.lavender,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    justifyContent: "space-between",
    gap: spacing.md,
  },
  queueHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  queueMetricBig: {
    fontSize: 30,
    lineHeight: 36,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  queueLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  queueIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  queueRowsList: {
    gap: 4,
  },
  queueRowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 10,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.68)",
  },
  queueRowText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  queueRowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  queueRowCount: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.lavenderText,
  },
  middleRowTablet: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
  },
  middleRowMobile: {
    flexDirection: "column",
    gap: layout.bentoGap,
  },
  middleColLeft: {
    flex: 1.35,
    minWidth: 0,
    gap: layout.bentoGap,
  },
  middleColRight: {
    flex: 1,
    minWidth: 0,
    gap: layout.bentoGap,
  },
  middleColMobile: {
    width: "100%",
    gap: layout.bentoGap,
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionHeading: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  sectionMetaText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  sectionLinkButton: {
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  sectionLinkText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  surfaceCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.md + 2,
    overflow: "hidden",
  },
  surfaceCardDesktop: {
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)",
        } as any)
      : {}),
  },
  emptyCardState: {
    minHeight: touchTarget.minHeight + 8,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
  },
  emptyCardText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    textAlign: "center",
  },
  weekGridRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  weekDayColumn: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  weekDayHeader: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
  },
  weekDayHeaderActive: {
    backgroundColor: bento.obsidian,
  },
  weekDayHeaderText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  weekDayHeaderTextActive: {
    color: bento.obsidianForeground,
  },
  weekSlotEmpty: {
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  weekSlotEmptyText: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  weekSlotCard: {
    minHeight: touchTarget.minHeight,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    gap: 2,
  },
  weekSlotCardActive: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  weekSlotTime: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    color: bento.pastelMutedText,
  },
  weekSlotSubject: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  weekSlotRoom: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  weekSlotTextActive: {
    color: bento.obsidianForeground,
  },
  weekSlotTextActiveMuted: {
    color: bento.obsidianMuted,
  },
  weekMobileList: {
    gap: 2,
  },
  weekMobileRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  weekMobileDayPill: {
    width: 44,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  weekMobileSlotsCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  weekMobileSlotCard: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    justifyContent: "center",
    gap: 2,
  },
  attentionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: touchTarget.minHeight + 8,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  attentionTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  attentionTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  attentionSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  warningPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.butter,
    flexShrink: 0,
  },
  warningPillText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.butterText,
  },
  infoPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlue,
    flexShrink: 0,
  },
  infoPillText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight + 4,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  checklistText: {
    flex: 1,
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  checklistTextDone: {
    color: bento.pastelMutedText,
    textDecorationLine: "line-through",
  },
  checklistTray: {
    backgroundColor: "#EFEFEB",
    borderRadius: radius.xxl,
    padding: 16,
    gap: 8,
  },
  checklistTrayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  checklistProgressText: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
    color: "#52525B",
  },
  checklistInnerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: shapes.inset,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: spacing.sm,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05)",
        } as any)
      : {}),
  },
  checklistBox: {
    width: 22,
    height: 22,
    borderRadius: shapes.badge,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  checklistBoxDone: {
    backgroundColor: "#1D4ED8",
  },
  checklistBoxTodo: {
    borderWidth: 1.5,
    borderColor: "#76767E",
    backgroundColor: "#FFFFFF",
  },
  checklistTextDoneDesktop: {
    color: "#52525B",
    textDecorationLine: "line-through",
  },
  quickSheetList: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  quickSheetItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: touchTarget.minHeight + 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
  },
  quickSheetIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  quickSheetTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  quickSheetTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  quickSheetSub: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
});
