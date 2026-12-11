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
import {
  formatLongDateWib,
  formatShortDateWib,
  useI18n,
} from "../../i18n";
import type { MessageKey } from "../../i18n/messages/id";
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

const WEEKDAYS: {
  key: DayOfWeek;
  shortKey: MessageKey;
  labelKey: MessageKey;
}[] = [
  {
    key: DayOfWeek.SENIN,
    shortKey: "dash.day.seninShort",
    labelKey: "dash.day.senin",
  },
  {
    key: DayOfWeek.SELASA,
    shortKey: "dash.day.selasaShort",
    labelKey: "dash.day.selasa",
  },
  {
    key: DayOfWeek.RABU,
    shortKey: "dash.day.rabuShort",
    labelKey: "dash.day.rabu",
  },
  {
    key: DayOfWeek.KAMIS,
    shortKey: "dash.day.kamisShort",
    labelKey: "dash.day.kamis",
  },
  {
    key: DayOfWeek.JUMAT,
    shortKey: "dash.day.jumatShort",
    labelKey: "dash.day.jumat",
  },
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

function getWibGreetingKey(wibHour: number): MessageKey {
  if (wibHour >= 4 && wibHour < 11) return "home.greeting.morning";
  if (wibHour >= 11 && wibHour < 15) return "home.greeting.noon";
  if (wibHour >= 15 && wibHour < 18) return "home.greeting.afternoon";
  return "home.greeting.evening";
}

function toMinutes(timeStr: string): number {
  const [hStr, mStr] = (timeStr || "00:00").split(":");
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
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
  const { t, language } = useI18n();

  const formatRoomLabel = (room?: string | null): string => {
    const cleaned = (room || "").trim().replace(/^(ruang|room)\s+/i, "");
    if (!cleaned) return t("dash.room.fallback");
    return t("dash.room.prefix", { name: cleaned });
  };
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
        setErrorMessage(err?.message || t("dash.error.load"));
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
  const hariIni = formatLongDateWib(language, new Date().toISOString(), {
    includeDay: true,
  });
  const firstName = (user?.name || t("dash.nameFallback")).trim().split(/\s+/)[0];
  const greetingTitle = `${t(getWibGreetingKey(wibNow.getHours()))}, ${firstName}`;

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
    ? t("dash.focus.next")
    : isWeekend && mondaySchedules.length > 0
    ? t("dash.focus.nextMonday")
    : t("dash.focus.nextSession");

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
      name: item.student_name || t("dash.studentFallback"),
      detail: item.reason || t("dash.attention.leaveDetail"),
      badge: t("dash.badge.waiting"),
      tone: "warning" as const,
      onPress: () => router.push("/(staff)/izin" as any),
    })),
    ...unreadThreadItems.slice(0, 3).map((thread) => ({
      id: `thread-${thread.id}`,
      name:
        thread.student_name ||
        thread.guardian_name ||
        t("dash.guardianFallback"),
      detail: thread.last_message || thread.subject,
      badge: t("dash.badge.newMessage"),
      tone: "info" as const,
      onPress: () => router.push(`/(staff)/chat/${thread.id}` as any),
    })),
  ].slice(0, 4);

  // Checklist Hari Ini
  const isAttendanceRecorded = (attendanceSummary?.today?.recorded ?? 0) > 0;
  const checklistItems = [
    {
      id: "check-attendance",
      label: t("dash.checklist.attendance"),
      done: isAttendanceRecorded,
      onPress: () => router.push("/(staff)/presensi" as any),
    },
    {
      id: "check-leaves",
      label:
        metrics.pendingLeaveCount > 0
          ? t("dash.checklist.leavesCount", {
              count: String(metrics.pendingLeaveCount),
            })
          : t("dash.checklist.leaves"),
      done: metrics.pendingLeaveCount === 0,
      onPress: () => router.push("/(staff)/izin" as any),
    },
    isAdmin
      ? {
          id: "check-invoices",
          label:
            metrics.waitingInvoiceCount > 0
              ? t("dash.checklist.invoicesCount", {
                  count: String(metrics.waitingInvoiceCount),
                })
              : t("dash.checklist.invoices"),
          done: metrics.waitingInvoiceCount === 0,
          onPress: () => router.push("/(staff)/keuangan" as any),
        }
      : {
          id: "check-messages",
          label:
            metrics.unreadMessageCount > 0
              ? t("dash.checklist.messagesCount", {
                  count: String(metrics.unreadMessageCount),
                })
              : t("dash.checklist.messages"),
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
                  accessibilityLabel={t("dash.importA11y")}
                >
                  <Ionicons
                    name="cloud-upload-outline"
                    size={16}
                    color={shadcn.foreground}
                  />
                  <Text style={styles.secondaryActionText}>
                    {t("dash.import")}
                  </Text>
                </SpringPressable>
              )}

              <SpringPressable
                onPress={() => setQuickActionOpen(true)}
                style={styles.quickCreatePill}
                accessibilityRole="button"
                accessibilityLabel={t("dash.quickA11y")}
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
                accessibilityLabel={t("notifications.title")}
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
                  accessibilityLabel={t("dash.quickA11y")}
                >
                  <Ionicons
                    name="add"
                    size={16}
                    color={bento.obsidianForeground}
                  />
                  <Text style={styles.quickCreateText}>
                    {t("dash.create")}
                  </Text>
                </SpringPressable>

                {isAdmin && (
                  <SpringPressable
                    onPress={() => setImportSheetOpen(true)}
                    style={styles.secondaryActionPill}
                    accessibilityRole="button"
                    accessibilityLabel={t("dash.importA11y")}
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color={shadcn.foreground}
                    />
                    <Text style={styles.secondaryActionText}>
                    {t("dash.import")}
                  </Text>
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
                  accessibilityLabel={t("home.a11y.announcements")}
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
                  accessibilityLabel={t("notifications.title")}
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
            message={t("dash.loading")}
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("dash.error.title")}
            message={errorMessage}
            actionLabel={t("dash.retry")}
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
                dateLabel={formatShortDateWib(
                  language,
                  highlightAnnouncement.created_at
                )}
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
                            {t("dash.verify.title")}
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
                            ? t("dash.verify.pendingBody")
                            : t("dash.verify.clearBody")}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => router.push("/(staff)/keuangan" as any)}
                        style={styles.focusCtaButton}
                        accessibilityRole="button"
                        accessibilityLabel={t("dash.verify.ctaA11y")}
                      >
                        <Text style={styles.focusCtaText}>
                          {t("dash.verify.title")}
                        </Text>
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
                            : t("dash.focus.noSchedule")}
                        </Text>
                        <Text style={styles.focusSubtext} numberOfLines={2}>
                          {focusSchedule
                            ? t("dash.focus.meta", {
                                room: formatRoomLabel(focusSchedule.room),
                                start: focusSchedule.start_time,
                                end: focusSchedule.end_time,
                              })
                            : t("dash.focus.readyBody")}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => router.push("/(staff)/presensi" as any)}
                        style={styles.focusCtaButton}
                        accessibilityRole="button"
                        accessibilityLabel={t("dash.focus.startA11y")}
                      >
                        <Text style={styles.focusCtaText}>
                          {t("dash.focus.start")}
                        </Text>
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
                          ? t("dash.att.today")
                          : t("dash.att.week")
                        : t("dash.att.month");
                    const calloutText = hasToday
                      ? t("dash.att.present", {
                          count: String(todaySummary?.hadir ?? 0),
                        })
                      : activeTrend?.callout || t("dash.att.noData");
                    const points = activeTrend?.points ?? [];

                    return (
                      <>
                        <MiniTrendChart
                          heroValue={heroValue}
                          heroLabel={heroLabel}
                          calloutText={calloutText}
                          points={points}
                          periods={[
                            { key: "1M", label: t("dash.period.week") },
                            { key: "1B", label: t("dash.period.month") },
                          ]}
                          activePeriod={trendPeriod}
                          onPeriodChange={setTrendPeriod}
                          style={styles.compactTrendChart}
                        />
                        <View style={styles.breakdownStrip}>
                          {hasToday ? (
                            <>
                              <Text style={styles.breakdownItem}>
                                {t("dash.att.hadir", {
                                  count: String(todaySummary?.hadir ?? 0),
                                })}
                              </Text>
                              <Text style={styles.breakdownDivider}>·</Text>
                              <Text style={styles.breakdownItem}>
                                {t("dash.att.sakit", {
                                  count: String(todaySummary?.sakit ?? 0),
                                })}
                              </Text>
                              <Text style={styles.breakdownDivider}>·</Text>
                              <Text style={styles.breakdownItem}>
                                {t("dash.att.izinAlpa", {
                                  count: String(
                                    (todaySummary?.izin ?? 0) +
                                      (todaySummary?.alpa ?? 0)
                                  ),
                                })}
                              </Text>
                            </>
                          ) : (
                            <Text style={styles.breakdownItem}>
                              {t("dash.att.notInput", {
                                count: String(metrics.studentCount),
                              })}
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
                      <Text style={styles.queueLabel}>
                        {t("dash.queue.title")}
                      </Text>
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
                      accessibilityLabel={t("dash.queue.leaveA11y", {
                        count: String(metrics.pendingLeaveCount),
                      })}
                    >
                      <Text style={styles.queueRowText}>
                        {t("dash.queue.leave")}
                      </Text>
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
                      accessibilityLabel={t("dash.queue.messageA11y", {
                        count: String(metrics.unreadMessageCount),
                      })}
                    >
                      <Text style={styles.queueRowText}>
                        {t("dash.queue.message")}
                      </Text>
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
                        accessibilityLabel={t("dash.queue.verifyA11y", {
                          count: String(metrics.waitingInvoiceCount),
                        })}
                      >
                        <Text style={styles.queueRowText}>
                          {t("dash.verify.title")}
                        </Text>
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
                          {t("dash.invoices.title")}
                        </Text>
                        <SpringPressable
                          onPress={() =>
                            router.push("/(staff)/keuangan" as any)
                          }
                          style={styles.sectionLinkButton}
                          accessibilityRole="button"
                          accessibilityLabel={t("dash.invoices.openA11y")}
                        >
                          <Text style={styles.sectionLinkText}>
                            {t("dash.seeAll")}
                          </Text>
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
                              {t("dash.invoices.empty")}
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
                                accessibilityLabel={t("dash.invoices.itemA11y", {
                                  title: inv.title,
                                })}
                              >
                                <View style={styles.attentionTextCol}>
                                  <Text
                                    style={styles.attentionTitle}
                                    numberOfLines={1}
                                  >
                                    {inv.student_name ||
                                      t("dash.studentFallback")}{" "}
                                    · {inv.title}
                                  </Text>
                                  <Text
                                    style={styles.attentionSubtitle}
                                    numberOfLines={1}
                                  >
                                    {formatRupiah(inv.amount)} ·{" "}
                                    {t("home.todo.due", {
                                      date: formatShortDateWib(
                                        language,
                                        inv.due_date
                                      ),
                                    })}
                                  </Text>
                                </View>
                                <View style={styles.warningPill}>
                                  <Text style={styles.warningPillText}>
                                    {t("dash.verify.action")}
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
                          {t("dash.week.title")}
                        </Text>
                        <Text style={styles.sectionMetaText}>
                          {t("dash.week.range")}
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
                              {t("dash.week.empty")}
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
                                      {t(day.shortKey)}
                                    </Text>
                                  </View>

                                  {daySlots.length === 0 ? (
                                    <View style={styles.weekSlotEmpty}>
                                      <Text style={styles.weekSlotEmptyText}>
                                        {t("dash.week.slotEmpty")}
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
                                          accessibilityLabel={t(
                                            "dash.week.slotA11y",
                                            {
                                              day: t(day.labelKey),
                                              start: slot.start_time,
                                              subject: slot.subject,
                                              room: formatRoomLabel(slot.room),
                                            }
                                          )}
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
                                        {t(day.shortKey)}
                                      </Text>
                                    </View>
                                    <View style={styles.weekMobileSlotsCol}>
                                      {daySlots.length === 0 ? (
                                        <Text style={styles.weekSlotEmptyText}>
                                          {t("dash.week.noSession")}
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
                                              accessibilityLabel={t(
                                                "dash.week.slotA11yShort",
                                                {
                                                  day: t(day.labelKey),
                                                  start: slot.start_time,
                                                  subject: slot.subject,
                                                }
                                              )}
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
                                                {slot.start_time} ·{" "}
                                                {formatRoomLabel(slot.room)}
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
                        {t("dash.attention.title")}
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
                            {t("dash.attention.empty")}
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
                              accessibilityLabel={t("dash.attention.itemA11y", {
                                name: item.name,
                                badge: item.badge,
                              })}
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
                            {t("dash.checklist.title")}
                          </Text>
                          <RollingNumber
                            value={t("dash.checklist.progress", {
                              done: String(doneChecklistCount),
                              total: String(checklistItems.length),
                            })}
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
                            {t("dash.checklist.title")}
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
        title={t("dash.quick.title")}
      >
        <View style={styles.quickSheetList}>
          <SpringPressable
            onPress={() => {
              setQuickActionOpen(false);
              router.push("/(staff)/presensi" as any);
            }}
            style={styles.quickSheetItem}
            accessibilityRole="button"
            accessibilityLabel={t("dash.quick.attendanceA11y")}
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
              <Text style={styles.quickSheetTitle}>
                {t("dash.quick.attendance")}
              </Text>
              <Text style={styles.quickSheetSub}>
                {t("dash.quick.attendanceBody")}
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
            accessibilityLabel={t("dash.quick.announceA11y")}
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
              <Text style={styles.quickSheetTitle}>
                {t("dash.quick.announce")}
              </Text>
              <Text style={styles.quickSheetSub}>
                {t("dash.quick.announceBody")}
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
              isAdmin
                ? t("dash.quick.financeA11y")
                : t("dash.quick.academicA11y")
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
                {isAdmin
                  ? t("dash.quick.finance")
                  : t("dash.quick.academic")}
              </Text>
              <Text style={styles.quickSheetSub}>
                {isAdmin
                  ? t("dash.quick.financeBody")
                  : t("dash.quick.academicBody")}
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
                accessibilityLabel={t("dash.quick.importA11y")}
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
                  <Text style={styles.quickSheetTitle}>
                    {t("dash.quick.import")}
                  </Text>
                  <Text style={styles.quickSheetSub}>
                    {t("dash.quick.importBody")}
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
                accessibilityLabel={t("dash.quick.masterA11y")}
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
                    {t("dash.quick.master")}
                  </Text>
                  <Text style={styles.quickSheetSub}>
                    {t("dash.quick.masterBody")}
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
