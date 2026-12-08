import React, { useState, useEffect, useCallback } from "react";
import {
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
  formatTanggalId,
  formatRupiah,
  AttendanceStatus,
  InvoiceStatus,
  buildSubjectReportSummary,
  type StudentDashboardResponse,
  type Announcement,
  type Invoice,
  type GradeNote,
} from "@neoschola/shared";
import {
  Screen,
  MiniTrendChart,
  UrgentAnnouncementBanner,
  DarkIconRow,
  Separator,
  Sheet,
  StateView,
  Avatar,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  headingAria,
  type PeriodOption,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import {
  dismissAnnouncementId,
  getDismissedAnnouncementIds,
  pickHighlightAnnouncement,
} from "../../lib/announcements";
import {
  bento,
  shadcn,
  breakpoints,
  layout,
  spacing,
  radius,
  typography,
  touchTarget,
  shapes,
} from "../../theme/tokens";

const PERIODS: PeriodOption[] = [
  { key: "7H", label: "7H" },
  { key: "30H", label: "30H" },
  { key: "Sem", label: "Sem" },
];

function getWibGreeting(): string {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibHour = new Date(utcMs + 7 * 3600000).getHours();
  if (wibHour >= 4 && wibHour < 11) return "Selamat pagi";
  if (wibHour >= 11 && wibHour < 15) return "Selamat siang";
  if (wibHour >= 15 && wibHour < 18) return "Selamat sore";
  return "Selamat malam";
}

interface ActionTodoItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: "danger" | "warning" | "info" | "lavender";
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;

  const {
    user,
    students,
    activeStudent,
    activeStudentId,
    setActiveStudentId,
    unreadNotificationCount,
  } = useAuth();

  const [dashboardData, setDashboardData] =
    useState<StudentDashboardResponse | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [grades, setGrades] = useState<GradeNote[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<string | null>(null);
  const [childSheetOpen, setChildSheetOpen] = useState<boolean>(false);

  useEffect(() => {
    setDismissedIds(getDismissedAnnouncementIds(user?.id));
  }, [user?.id]);

  const [activePeriod, setActivePeriod] = useState<string>("30H");

  const fetchDashboard = useCallback(
    async (isRefresh = false) => {
      if (!activeStudent?.id) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);
      setPartialError(null);

      try {
        const [dashRes, annRes, invRes, gradeRes] = await Promise.all([
          api.getStudentDashboard(activeStudent.id),
          api.getAnnouncements({ class_id: activeStudent.class_id }),
          api
            .getInvoices({ student_id: activeStudent.id })
            .then((res) => ({ ok: true as const, invoices: res.invoices || [] }))
            .catch(() => ({ ok: false as const, invoices: [] as Invoice[] })),
          api
            .getGrades({ student_id: activeStudent.id })
            .then((res) => ({ ok: true as const, grades: res.grades || [] }))
            .catch(() => ({ ok: false as const, grades: [] as GradeNote[] })),
        ]);

        setDashboardData(dashRes);
        setAnnouncements(annRes.announcements || []);
        setInvoices(invRes.invoices || []);
        setGrades(gradeRes.grades || []);
        const partial: string[] = [];
        if (!invRes.ok) partial.push("tagihan");
        if (!gradeRes.ok) partial.push("nilai");
        if (partial.length > 0) {
          setPartialError(`Sebagian data belum dimuat (${partial.join(", ")}). Tarik untuk muat ulang.`);
        }
      } catch (err: any) {
        setErrorMessage(
          err?.message ||
            "Gagal memuat ringkasan beranda. Periksa koneksi internet Anda."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeStudent?.id, activeStudent?.class_id]
  );

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const hariIni = formatTanggalId(new Date().toISOString(), {
    includeDay: true,
  });

  const firstName = (user?.name || "Wali Murid").trim().split(/\s+/)[0];
  const greetingTitle = `${getWibGreeting()}, ${firstName}`;

  const getAttendanceCallout = () => {
    if (!dashboardData?.attendance_today) {
      return "Belum Tercatat";
    }
    const att = dashboardData.attendance_today;
    switch (att.status) {
      case AttendanceStatus.HADIR:
        return att.check_in_time ? `Hadir ${att.check_in_time}` : "Hadir";
      case AttendanceStatus.SAKIT:
        return "Sakit";
      case AttendanceStatus.IZIN:
        return "Izin";
      case AttendanceStatus.ALPA:
        return "Alpa";
      default:
        return "Belum Tercatat";
    }
  };

  const periodKey = (
    activePeriod === "7H" || activePeriod === "30H" || activePeriod === "Sem"
      ? activePeriod
      : "30H"
  ) as "7H" | "30H" | "Sem";
  const currentTrend = dashboardData?.attendance_trends?.[periodKey];
  const totalSummary =
    (dashboardData?.attendance_summary?.hadir ?? 0) +
    (dashboardData?.attendance_summary?.sakit ?? 0) +
    (dashboardData?.attendance_summary?.izin ?? 0) +
    (dashboardData?.attendance_summary?.alpa ?? 0);

  const heroValue =
    currentTrend && currentTrend.total > 0
      ? `${currentTrend.percentage}%`
      : totalSummary > 0
      ? `${dashboardData?.attendance_summary?.percentage ?? 0}%`
      : "-";

  const heroLabel =
    periodKey === "7H"
      ? "Kehadiran 7 Hari Terakhir"
      : periodKey === "30H"
      ? "Kehadiran 30 Hari"
      : "Kehadiran Semester";

  const points = currentTrend?.points ?? [];

  const highlightAnnouncement = pickHighlightAnnouncement(
    announcements,
    dismissedIds
  );

  // Unified Actionable Todo: tagihan belum lunas + pengumuman belum dibaca + tugas aktif
  const unpaidInvoices = invoices.filter(
    (inv) =>
      inv.status === InvoiceStatus.UNPAID ||
      inv.status === InvoiceStatus.OVERDUE ||
      inv.status === InvoiceStatus.REJECTED
  );

  const unreadAnnouncements = [...announcements]
    .filter((ann) => !ann.is_read)
    .sort((a, b) => {
      const rank = (ann: Announcement) =>
        ann.category === "DARURAT" ? 0 : ann.is_pinned ? 1 : 2;
      return rank(a) - rank(b);
    })
    .slice(0, 2);

  const activeAssignments = dashboardData?.assignments_active || [];

  const todoItems: ActionTodoItem[] = [
    ...unpaidInvoices.map((inv) => ({
      id: `inv-${inv.id}`,
      title: inv.title,
      subtitle: `${formatRupiah(inv.amount)} · Jatuh tempo ${formatTanggalId(
        inv.due_date,
        { shortMonth: true }
      )}`,
      badge:
        inv.status === InvoiceStatus.OVERDUE
          ? "Terlambat"
          : inv.status === InvoiceStatus.REJECTED
          ? "Ditolak"
          : "Tagihan",
      tone: (inv.status === InvoiceStatus.OVERDUE ||
      inv.status === InvoiceStatus.REJECTED
        ? "danger"
        : "warning") as ActionTodoItem["tone"],
      icon: "wallet-outline" as const,
      onPress: () => router.push("/(tabs)/keuangan"),
    })),
    ...unreadAnnouncements.map((ann) => ({
      id: `ann-${ann.id}`,
      title: ann.title,
      subtitle: formatTanggalId(ann.created_at, { shortMonth: true }),
      badge: ann.category,
      tone: (ann.category === "DARURAT"
        ? "danger"
        : "info") as ActionTodoItem["tone"],
      icon: (ann.category === "DARURAT"
        ? "alert-circle-outline"
        : "megaphone-outline") as keyof typeof Ionicons.glyphMap,
      onPress: () => router.push("/(tabs)/pengumuman"),
    })),
    ...activeAssignments.slice(0, 2).map((assign) => ({
      id: `assign-${assign.id}`,
      title: assign.title,
      subtitle: `${assign.subject} · Tenggat ${formatTanggalId(
        assign.due_date,
        { shortMonth: true }
      )}`,
      badge: "Tugas",
      tone: "lavender" as const,
      icon: "document-text-outline" as const,
      onPress: () =>
        router.push({
          pathname: "/(tabs)/akademik",
          params: { tab: "TUGAS" },
        } as any),
    })),
  ];

  const getTodoColors = (tone: ActionTodoItem["tone"]) => {
    switch (tone) {
      case "danger":
        return {
          bg: shadcn.status.danger.bg,
          text: shadcn.status.danger.text,
        };
      case "warning":
        return {
          bg: bento.butter,
          text: bento.butterText,
        };
      case "info":
        return {
          bg: bento.iceBlue,
          text: bento.iceBlueText,
        };
      case "lavender":
      default:
        return {
          bg: bento.lavender,
          text: bento.lavenderText,
        };
    }
  };

  // Kabar Anak metrics
  const childNickname =
    activeStudent?.nickname ||
    activeStudent?.full_name.trim().split(/\s+/)[0] ||
    "Anak";
  const hadirDays = dashboardData?.attendance_summary?.hadir ?? 0;
  const sakitIzinDays =
    (dashboardData?.attendance_summary?.sakit ?? 0) +
    (dashboardData?.attendance_summary?.izin ?? 0);
  const attendancePctDisplay =
    totalSummary > 0
      ? `${dashboardData?.attendance_summary?.percentage ?? 0}%`
      : heroValue;

  const subjectReportRows = buildSubjectReportSummary(grades);
  const avgGradeRaw =
    subjectReportRows.length > 0
      ? subjectReportRows.reduce((sum, r) => sum + r.finalScore, 0) /
        subjectReportRows.length
      : null;
  const avgGradeDisplay =
    avgGradeRaw === null
      ? "-"
      : Number.isInteger(avgGradeRaw)
      ? String(avgGradeRaw)
      : avgGradeRaw.toFixed(1);
  const lowestGrade =
    grades.length > 0
      ? [...grades].sort((a, b) => a.score - b.score)[0]
      : null;
  const gradeNoteSummary =
    grades.length === 0
      ? "Belum ada nilai dirilis"
      : lowestGrade && lowestGrade.score < 80
      ? `Perlu perhatian: ${lowestGrade.subject} (${lowestGrade.score})`
      : `Stabil di ${grades.length} mapel`;

  const childDisplayLabel = activeStudent
    ? activeStudent.nickname || activeStudent.full_name
    : "";

  const handlePressChildPill = () => {
    if (students.length > 1) {
      setChildSheetOpen(true);
    }
  };

  return (
    <Screen
      scroll={false}
      headerShown={false}
      style={[styles.screen, isTablet && styles.screenDesktop]}
    >
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.scrollContentTablet,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: isTablet ? 16 : 8,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchDashboard(true)}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Top Bar Hemat Ruang: Sapaan Personal + Pill Pemilih Anak */}
        <View style={styles.headerContainer}>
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
                {Boolean(activeStudent) && (
                  <SpringPressable
                    onPress={handlePressChildPill}
                    disabled={students.length <= 1}
                    style={[
                      styles.childHeaderPill,
                      students.length > 1 && styles.childHeaderPillInteractive,
                    ]}
                    accessibilityRole={students.length > 1 ? "button" : "text"}
                    accessibilityLabel={
                      students.length > 1
                        ? `Anak aktif ${childDisplayLabel}. Ketuk untuk mengganti anak.`
                        : `Anak aktif ${childDisplayLabel}`
                    }
                  >
                    <View style={styles.childHeaderDot}>
                      <Text style={styles.childHeaderDotText}>
                        {childDisplayLabel.slice(0, 1).toUpperCase() || "A"}
                      </Text>
                    </View>
                    <Text style={styles.childHeaderText} numberOfLines={1}>
                      {childDisplayLabel}
                      {activeStudent?.class_name
                        ? ` · ${activeStudent.class_name}`
                        : ""}
                    </Text>
                    {students.length > 1 && (
                      <Ionicons
                        name="chevron-down"
                        size={14}
                        color={bento.pastelMutedText}
                      />
                    )}
                  </SpringPressable>
                )}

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
                {Boolean(activeStudent) ? (
                  <SpringPressable
                    onPress={handlePressChildPill}
                    disabled={students.length <= 1}
                    style={[
                      styles.childHeaderPill,
                      students.length > 1 && styles.childHeaderPillInteractive,
                    ]}
                    accessibilityRole={students.length > 1 ? "button" : "text"}
                    accessibilityLabel={
                      students.length > 1
                        ? `Anak aktif ${childDisplayLabel}. Ketuk untuk mengganti anak.`
                        : `Anak aktif ${childDisplayLabel}`
                    }
                  >
                    <View style={styles.childHeaderDot}>
                      <Text style={styles.childHeaderDotText}>
                        {childDisplayLabel.slice(0, 1).toUpperCase() || "A"}
                      </Text>
                    </View>
                    <Text style={styles.childHeaderText} numberOfLines={1}>
                      {childDisplayLabel}
                      {activeStudent?.class_name
                        ? ` · ${activeStudent.class_name}`
                        : ""}
                    </Text>
                    {students.length > 1 && (
                      <Ionicons
                        name="chevron-down"
                        size={14}
                        color={bento.pastelMutedText}
                      />
                    )}
                  </SpringPressable>
                ) : (
                  <View />
                )}

                <View style={styles.headerMobileRightIcons}>
                  <SpringPressable
                    onPress={() => router.push("/(tabs)/pengumuman")}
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
        </View>

        {loading ? (
          <StateView
            type="loading"
            message="Memuat ringkasan beranda sekolah..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Beranda"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchDashboard()}
          />
        ) : !activeStudent ? (
          <StateView
            type="empty"
            title="Tidak Ada Siswa Terhubung"
            message="Akun Anda belum terhubung dengan data peserta didik aktif. Silakan hubungi Tata Usaha sekolah."
            actionLabel="Muat Ulang"
            onAction={() => fetchDashboard()}
          />
        ) : (
          <FadeSlideView
            transitionKey={activeStudentId || "default"}
            offsetY={6}
            style={styles.activeStudentContent}
          >
            {highlightAnnouncement && (
              <UrgentAnnouncementBanner
                title={highlightAnnouncement.title}
                content={highlightAnnouncement.content}
                category={highlightAnnouncement.category}
                isUrgent={highlightAnnouncement.category === "DARURAT"}
                dateLabel={formatTanggalId(highlightAnnouncement.created_at, {
                  shortMonth: true,
                })}
                onPress={() => router.push("/(tabs)/pengumuman")}
                onDismiss={() =>
                  setDismissedIds(
                    dismissAnnouncementId(highlightAnnouncement.id, user?.id)
                  )
                }
              />
            )}

            {partialError ? (
              <View style={styles.partialErrorBanner}>
                <Ionicons name="cloud-offline-outline" size={16} color={bento.butterText} />
                <Text style={styles.partialErrorText}>{partialError}</Text>
              </View>
            ) : null}

            {/* Banner Prioritas ALPA dengan 2 tombol aksi 1-tap sejajar */}
            {dashboardData?.attendance_today?.status ===
              AttendanceStatus.ALPA && (
              <FadeSlideView offsetY={8}>
                <View style={styles.alpaBannerCard}>
                  <View style={styles.alpaBadge}>
                    <Ionicons
                      name="alert-circle"
                      size={14}
                      color={bento.obsidian}
                    />
                    <Text style={styles.alpaBadgeText}>Perlu Tindakan</Text>
                  </View>
                  <Text style={styles.alpaTitle}>
                    Ananda Tercatat Alpa Hari Ini
                  </Text>
                  <Text style={styles.alpaDescription}>
                    Kirim keterangan izin/sakit atau hubungi wali kelas sekarang
                    agar catatan presensi segera diperbarui.
                  </Text>
                  <View style={styles.alpaActionRow}>
                    <SpringPressable
                      onPress={() =>
                        router.push({
                          pathname: "/(tabs)/presensi",
                          params: { openLeave: "1" },
                        } as any)
                      }
                      style={styles.alpaPrimaryButton}
                      accessibilityRole="button"
                      accessibilityLabel="Kirim alasan ketidakhadiran"
                    >
                      <Ionicons
                        name="document-text-outline"
                        size={16}
                        color={bento.obsidian}
                      />
                      <Text style={styles.alpaPrimaryButtonText}>
                        Kirim Alasan
                      </Text>
                    </SpringPressable>

                    <SpringPressable
                      onPress={() => router.push("/(tabs)/pesan")}
                      style={styles.alpaSecondaryButton}
                      accessibilityRole="button"
                      accessibilityLabel="Hubungi guru wali kelas"
                    >
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={16}
                        color={bento.obsidianForeground}
                      />
                      <Text style={styles.alpaSecondaryButtonText}>
                        Hubungi Guru
                      </Text>
                    </SpringPressable>
                  </View>
                </View>
              </FadeSlideView>
            )}

            {/* Layout Utama: Tablet 2 Kolom Seimbang, Mobile Vertikal */}
            <View
              style={[
                styles.mainGrid,
                isTablet ? styles.mainGridTablet : styles.mainGridMobile,
              ]}
            >
              {/* Kolom Kiri: Perlu Dilakukan + Kabar Anak */}
              <View
                style={
                  isTablet ? styles.tabletColumn : styles.mobileFullColumn
                }
              >
                <StaggerItem index={0} style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      Perlu Dilakukan
                    </Text>
                    {todoItems.length > 0 && (
                      <View style={styles.countBadge}>
                        <Text style={styles.countBadgeText}>
                          {todoItems.length}
                        </Text>
                      </View>
                    )}
                  </View>

                  {isTablet ? (
                    <View style={styles.desktopTray}>
                      {todoItems.length === 0 ? (
                        <View style={styles.desktopInnerCard}>
                          <View style={styles.calmDoneRow}>
                            <View style={styles.calmDoneIcon}>
                              <Ionicons
                                name="checkmark-circle"
                                size={20}
                                color={bento.mintText}
                              />
                            </View>
                            <Text style={styles.calmDoneText}>
                              Semua agenda dan tagihan hari ini sudah beres.
                            </Text>
                          </View>
                        </View>
                      ) : (
                        todoItems.map((item) => {
                          const toneColor = getTodoColors(item.tone);
                          return (
                            <SpringPressable
                              key={item.id}
                              onPress={item.onPress}
                              style={[styles.todoRow, styles.desktopInnerCard]}
                              accessibilityRole="button"
                              accessibilityLabel={item.title}
                            >
                              <View
                                style={[
                                  styles.todoIconBox,
                                  { backgroundColor: toneColor.bg },
                                ]}
                              >
                                <Ionicons
                                  name={item.icon}
                                  size={18}
                                  color={toneColor.text}
                                />
                              </View>
                              <View style={styles.todoTextCol}>
                                <Text
                                  style={styles.todoTitle}
                                  numberOfLines={1}
                                >
                                  {item.title}
                                </Text>
                                <Text
                                  style={styles.todoSubtitle}
                                  numberOfLines={1}
                                >
                                  {item.subtitle}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.todoTagPill,
                                  { backgroundColor: toneColor.bg },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.todoTagText,
                                    { color: toneColor.text },
                                  ]}
                                >
                                  {item.badge}
                                </Text>
                              </View>
                              <Ionicons
                                name="chevron-forward"
                                size={16}
                                color={shadcn.mutedForeground}
                              />
                            </SpringPressable>
                          );
                        })
                      )}
                    </View>
                  ) : (
                    <View style={styles.surfaceCard}>
                      {todoItems.length === 0 ? (
                        <View style={styles.calmDoneRow}>
                          <View style={styles.calmDoneIcon}>
                            <Ionicons
                              name="checkmark-circle"
                              size={20}
                              color={bento.mintText}
                            />
                          </View>
                          <Text style={styles.calmDoneText}>
                            Semua agenda dan tagihan hari ini sudah beres.
                          </Text>
                        </View>
                      ) : (
                        todoItems.map((item, idx) => {
                          const toneColor = getTodoColors(item.tone);
                          return (
                            <React.Fragment key={item.id}>
                              {idx > 0 && <Separator />}
                              <SpringPressable
                                onPress={item.onPress}
                                style={styles.todoRow}
                                accessibilityRole="button"
                                accessibilityLabel={item.title}
                              >
                                <View
                                  style={[
                                    styles.todoIconBox,
                                    { backgroundColor: toneColor.bg },
                                  ]}
                                >
                                  <Ionicons
                                    name={item.icon}
                                    size={18}
                                    color={toneColor.text}
                                  />
                                </View>
                                <View style={styles.todoTextCol}>
                                  <Text
                                    style={styles.todoTitle}
                                    numberOfLines={1}
                                  >
                                    {item.title}
                                  </Text>
                                  <Text
                                    style={styles.todoSubtitle}
                                    numberOfLines={1}
                                  >
                                    {item.subtitle}
                                  </Text>
                                </View>
                                <View
                                  style={[
                                    styles.todoTagPill,
                                    { backgroundColor: toneColor.bg },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.todoTagText,
                                      { color: toneColor.text },
                                    ]}
                                  >
                                    {item.badge}
                                  </Text>
                                </View>
                                <Ionicons
                                  name="chevron-forward"
                                  size={16}
                                  color={shadcn.mutedForeground}
                                />
                              </SpringPressable>
                            </React.Fragment>
                          );
                        })
                      )}
                    </View>
                  )}
                </StaggerItem>

                <StaggerItem index={1} style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      Kabar {childNickname}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.surfaceCard,
                      isTablet && styles.desktopCardShadow,
                    ]}
                  >
                    {/* Baris 1: Kehadiran */}
                    <SpringPressable
                      onPress={() => router.push("/(tabs)/presensi")}
                      style={styles.kabarRow}
                      accessibilityRole="button"
                      accessibilityLabel={`Kehadiran ${childNickname}: ${attendancePctDisplay}`}
                    >
                      <View
                        style={[
                          styles.kabarIconBox,
                          { backgroundColor: bento.mint },
                        ]}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={19}
                          color={bento.mintText}
                        />
                      </View>
                      <View style={styles.kabarTextCol}>
                        <Text style={styles.kabarLabel}>Kehadiran</Text>
                        <Text style={styles.kabarDetail} numberOfLines={1}>
                          Hadir {hadirDays} hari · {sakitIzinDays} sakit/izin
                        </Text>
                      </View>
                      <Text style={styles.kabarValue}>
                        {attendancePctDisplay}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={shadcn.mutedForeground}
                      />
                    </SpringPressable>

                    <Separator />

                    {/* Baris 2: Nilai */}
                    <SpringPressable
                      onPress={() =>
                        router.push({
                          pathname: "/(tabs)/akademik",
                          params: { tab: "NILAI" },
                        } as any)
                      }
                      style={styles.kabarRow}
                      accessibilityRole="button"
                      accessibilityLabel={`Nilai rata-rata ${childNickname}: ${avgGradeDisplay}`}
                    >
                      <View
                        style={[
                          styles.kabarIconBox,
                          { backgroundColor: bento.iceBlue },
                        ]}
                      >
                        <Ionicons
                          name="ribbon-outline"
                          size={19}
                          color={bento.iceBlueText}
                        />
                      </View>
                      <View style={styles.kabarTextCol}>
                        <Text style={styles.kabarLabel}>Nilai</Text>
                        <Text style={styles.kabarDetail} numberOfLines={1}>
                          {gradeNoteSummary}
                        </Text>
                      </View>
                      <Text style={styles.kabarValue}>{avgGradeDisplay}</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={shadcn.mutedForeground}
                      />
                    </SpringPressable>

                    <Separator />

                    {/* Baris 3: Tugas & PR */}
                    <SpringPressable
                      onPress={() =>
                        router.push({
                          pathname: "/(tabs)/akademik",
                          params: { tab: "TUGAS" },
                        } as any)
                      }
                      style={styles.kabarRow}
                      accessibilityRole="button"
                      accessibilityLabel={`Tugas dan PR ${childNickname}: ${activeAssignments.length} aktif`}
                    >
                      <View
                        style={[
                          styles.kabarIconBox,
                          { backgroundColor: bento.lavender },
                        ]}
                      >
                        <Ionicons
                          name="document-text-outline"
                          size={19}
                          color={bento.lavenderText}
                        />
                      </View>
                      <View style={styles.kabarTextCol}>
                        <Text style={styles.kabarLabel}>Tugas & PR</Text>
                        <Text style={styles.kabarDetail} numberOfLines={1}>
                          {activeAssignments[0]?.title ||
                            "Tidak ada tugas aktif"}
                        </Text>
                      </View>
                      <Text style={styles.kabarValue}>
                        {activeAssignments.length > 0
                          ? `${activeAssignments.length} aktif`
                          : "Beres"}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={shadcn.mutedForeground}
                      />
                    </SpringPressable>
                  </View>
                </StaggerItem>
              </View>

              {/* Kolom Kanan: MiniTrendChart + Jadwal Hari Ini */}
              <View
                style={
                  isTablet ? styles.tabletColumn : styles.mobileFullColumn
                }
              >
                <StaggerItem index={2} style={styles.sectionBlock}>
                  <MiniTrendChart
                    heroValue={heroValue}
                    heroLabel={heroLabel}
                    calloutText={getAttendanceCallout()}
                    points={points}
                    periods={PERIODS}
                    activePeriod={activePeriod}
                    onPeriodChange={(key) => setActivePeriod(key)}
                    style={isTablet ? styles.desktopCardShadow : undefined}
                  />

                  {isTablet && points.length > 0 && (
                    <View
                      style={[styles.streakCard, styles.desktopCardShadow]}
                      accessibilityLabel={`Streak kehadiran ${heroLabel}`}
                    >
                      <View style={styles.streakHeaderRow}>
                        <Text style={styles.streakTitle}>Streak Kehadiran</Text>
                        <Text style={styles.streakPeriodLabel}>
                          {periodKey === "7H"
                            ? "7 hari terakhir"
                            : periodKey === "30H"
                            ? "30 hari terakhir"
                            : "Semester ini"}
                        </Text>
                      </View>
                      <View style={styles.streakSquaresRow}>
                        {points.map((pt, idx) => {
                          const boxColor =
                            pt.value >= 80
                              ? "#2563EB"
                              : pt.value > 0
                              ? "#60A5FA"
                              : "#D4D4CE";
                          return (
                            <View
                              key={`${pt.label}-${idx}`}
                              style={styles.streakItem}
                              accessibilityLabel={`${pt.label}: ${pt.value}%`}
                            >
                              <View
                                style={[
                                  styles.streakSquare,
                                  { backgroundColor: boxColor },
                                ]}
                              />
                              <Text
                                style={styles.streakPointLabel}
                                numberOfLines={1}
                              >
                                {pt.label}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </StaggerItem>

                <StaggerItem index={3} style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      Jadwal Hari Ini
                    </Text>
                    <SpringPressable
                      onPress={() => router.push("/(tabs)/akademik")}
                      style={styles.sectionLinkButton}
                      accessibilityRole="button"
                      accessibilityLabel="Lihat semua jadwal pelajaran"
                    >
                      <Text style={styles.sectionLinkText}>Semua</Text>
                    </SpringPressable>
                  </View>

                  {isTablet ? (
                    <View style={styles.desktopTray}>
                      <FadeSlideView
                        transitionKey={activeStudent.id}
                        offsetY={6}
                        style={styles.desktopTrayList}
                      >
                        {!dashboardData?.schedules_today ||
                        dashboardData.schedules_today.length === 0 ? (
                          <View style={styles.desktopInnerCard}>
                            <View style={styles.emptyInlineRow}>
                              <Text style={styles.emptyInlineText}>
                                Tidak ada jadwal kegiatan belajar di kelas hari
                                ini.
                              </Text>
                            </View>
                          </View>
                        ) : (
                          dashboardData.schedules_today.map((schedule) => {
                            const rawRoom = (schedule.room || "").trim();
                            const roomLabel = !rawRoom
                              ? ""
                              : /^ruang\b/i.test(rawRoom)
                              ? rawRoom
                              : `Ruang ${rawRoom}`;
                            return (
                              <View
                                key={schedule.id}
                                style={styles.desktopScheduleInnerCard}
                              >
                                <DarkIconRow
                                  icon="time-outline"
                                  title={schedule.subject}
                                  subtitle={
                                    roomLabel
                                      ? `${schedule.teacher_name} · ${roomLabel}`
                                      : schedule.teacher_name
                                  }
                                  rightPrimary={`${schedule.start_time} - ${schedule.end_time}`}
                                  rightSecondary="WIB"
                                  onPress={() =>
                                    router.push("/(tabs)/akademik")
                                  }
                                  accessibilityLabel={`Jadwal: ${schedule.subject}, waktu ${schedule.start_time} sampai ${schedule.end_time}`}
                                />
                              </View>
                            );
                          })
                        )}
                      </FadeSlideView>
                    </View>
                  ) : (
                    <View style={styles.activityListCard}>
                      <FadeSlideView
                        transitionKey={activeStudent.id}
                        offsetY={6}
                      >
                        {!dashboardData?.schedules_today ||
                        dashboardData.schedules_today.length === 0 ? (
                          <View style={styles.emptyInlineRow}>
                            <Text style={styles.emptyInlineText}>
                              Tidak ada jadwal kegiatan belajar di kelas hari
                              ini.
                            </Text>
                          </View>
                        ) : (
                          dashboardData.schedules_today.map((schedule, idx) => {
                            const rawRoom = (schedule.room || "").trim();
                            const roomLabel = !rawRoom
                              ? ""
                              : /^ruang\b/i.test(rawRoom)
                              ? rawRoom
                              : `Ruang ${rawRoom}`;
                            return (
                              <React.Fragment key={schedule.id}>
                                {idx > 0 && <Separator />}
                                <DarkIconRow
                                  icon="time-outline"
                                  title={schedule.subject}
                                  subtitle={
                                    roomLabel
                                      ? `${schedule.teacher_name} · ${roomLabel}`
                                      : schedule.teacher_name
                                  }
                                  rightPrimary={`${schedule.start_time} - ${schedule.end_time}`}
                                  rightSecondary="WIB"
                                  onPress={() =>
                                    router.push("/(tabs)/akademik")
                                  }
                                  accessibilityLabel={`Jadwal: ${schedule.subject}, waktu ${schedule.start_time} sampai ${schedule.end_time}`}
                                />
                              </React.Fragment>
                            );
                          })
                        )}
                      </FadeSlideView>
                    </View>
                  )}
                </StaggerItem>
              </View>
            </View>
          </FadeSlideView>
        )}
      </ScrollView>

      {/* Sheet Pemilih Anak */}
      <Sheet
        visible={childSheetOpen}
        onClose={() => setChildSheetOpen(false)}
        title="Pilih Anak"
      >
        <View style={styles.childSheetList}>
          {students.map((student) => {
            const isSelected = student.id === activeStudentId;
            return (
              <SpringPressable
                key={student.id}
                onPress={() => {
                  setActiveStudentId(student.id);
                  setChildSheetOpen(false);
                }}
                style={[
                  styles.childSheetItem,
                  isSelected && styles.childSheetItemSelected,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Pilih ${student.full_name}`}
              >
                <Avatar name={student.full_name} size="sm" />
                <View style={styles.childSheetInfo}>
                  <Text style={styles.childSheetName}>{student.full_name}</Text>
                  <Text style={styles.childSheetMeta}>
                    {student.class_name || "Siswa"} · NIS {student.nis}
                  </Text>
                </View>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={bento.obsidian}
                  />
                )}
              </SpringPressable>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: bento.surface,
  },
  screenDesktop: {
    backgroundColor: "#F7F7F5",
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    gap: layout.bentoGap,
  },
  activeStudentContent: {
    gap: layout.bentoGap,
  },
  scrollContentTablet: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
  },
  headerContainer: {
    paddingVertical: 4,
  },
  headerMobileStack: {
    gap: 10,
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
  headerMobileGreetingBlock: {
    gap: 2,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  headerTitleCol: {
    flexShrink: 1,
    minWidth: 180,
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
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  childHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    gap: 6,
    maxWidth: 210,
  },
  childHeaderPillInteractive: {
    backgroundColor: bento.surface,
  },
  childHeaderDot: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  childHeaderDotText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  childHeaderText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    flexShrink: 1,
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
  profilePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: bento.pillSurface,
    borderRadius: radius.full,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  profilePillName: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    marginHorizontal: 4,
    maxWidth: 90,
  },
  partialErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: bento.butter,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: shadcn.status.warning.border,
  },
  partialErrorText: {
    flex: 1,
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: bento.butterText,
    lineHeight: typography.lineHeight.sm,
  },
  alpaBannerCard: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    gap: spacing.sm,
  },
  alpaBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: bento.creamBadge,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  alpaBadgeText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.obsidian,
  },
  alpaTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.snug,
  },
  alpaDescription: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  alpaActionRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: 4,
  },
  alpaPrimaryButton: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  alpaPrimaryButtonText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  alpaSecondaryButton: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.obsidianHover,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  alpaSecondaryButtonText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  mainGrid: {
    gap: layout.bentoGap,
  },
  mainGridTablet: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
  },
  mainGridMobile: {
    flexDirection: "column",
  },
  tabletColumn: {
    flex: 1,
    minWidth: 0,
    gap: layout.bentoGap,
  },
  mobileFullColumn: {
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
    gap: spacing.sm,
  },
  sectionHeading: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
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
  countBadge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.obsidianForeground,
  },
  surfaceCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    overflow: "hidden",
  },
  calmDoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: touchTarget.minHeight + 8,
    paddingVertical: spacing.sm,
  },
  calmDoneIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: bento.mint,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  calmDoneText: {
    flex: 1,
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  todoRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight + 12,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  todoIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  todoTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  todoTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  todoSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  todoTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  todoTagText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
  },
  kabarRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight + 12,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  kabarIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  kabarTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kabarLabel: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  kabarDetail: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  kabarValue: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
    flexShrink: 0,
  },
  activityListCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: 20,
    paddingVertical: 8,
    overflow: "hidden",
  },
  desktopCardShadow: {
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)",
        } as any)
      : {}),
  },
  desktopTray: {
    backgroundColor: "#EFEFEB",
    borderRadius: radius.xxl,
    padding: 12,
    gap: 8,
  },
  desktopTrayList: {
    gap: 8,
  },
  desktopInnerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: shapes.inset,
    paddingHorizontal: 14,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05)",
        } as any)
      : {}),
  },
  desktopScheduleInnerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: shapes.inset,
    paddingHorizontal: 12,
    paddingVertical: 2,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05)",
        } as any)
      : {}),
  },
  streakCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: 10,
  },
  streakHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  streakTitle: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  streakPeriodLabel: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    color: "#52525B",
  },
  streakSquaresRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  streakItem: {
    alignItems: "center",
    gap: 4,
    minWidth: 28,
  },
  streakSquare: {
    width: 24,
    height: 24,
    borderRadius: shapes.badge,
  },
  streakPointLabel: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
    color: "#52525B",
  },
  emptyInlineRow: {
    padding: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    minHeight: touchTarget.minHeight,
  },
  emptyInlineText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    textAlign: "center",
  },
  childSheetList: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  childSheetItem: {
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
  childSheetItemSelected: {
    borderColor: bento.obsidian,
    backgroundColor: bento.pillSurface,
  },
  childSheetInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  childSheetName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  childSheetMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
});
