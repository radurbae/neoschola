import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  LeaveType,
  LeaveStatus,
  AttendanceStatus,
  type Attendance,
  type SessionAttendanceRecord,
  type LeaveRequest,
  type StudentDashboardResponse,
} from "@neoschola/shared";
import {
  Screen,
  DarkIconRow,
  Tabs,
  Separator,
  Sheet,
  Button,
  Label,
  Input,
  Alert,
  Avatar,
  StateView,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import {
  bento,
  shadcn,
  breakpoints,
  layout,
  spacing,
  radius,
  typography,
  touchTarget,
} from "../../theme/tokens";

const HARI_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const BULAN_PENDEK_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const BULAN_LENGKAP_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function getWibTodayDateStr(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeTimestamp(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return `${trimmed.replace(" ", "T")}Z`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00+07:00`;
  }
  return trimmed;
}

function formatWibDate(
  dateStr: string,
  opts?: { includeDay?: boolean; shortMonth?: boolean }
): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;

  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const d = wib.getUTCDate();
  const m = opts?.shortMonth
    ? BULAN_PENDEK_ID[wib.getUTCMonth()]
    : BULAN_LENGKAP_ID[wib.getUTCMonth()];
  const y = wib.getUTCFullYear();

  if (opts?.includeDay) {
    return `${HARI_ID[wib.getUTCDay()]}, ${d} ${m} ${y}`;
  }
  return `${d} ${m} ${y}`;
}

function formatTodayStatusLabel(
  today: StudentDashboardResponse["attendance_today"]
): { label: string; detail: string; tone: "mint" | "butter" | "iceBlue" | "danger" | "neutral" } {
  if (!today) {
    return {
      label: "Belum Tercatat",
      detail: "Presensi hari ini belum diinput oleh wali kelas",
      tone: "neutral",
    };
  }
  switch (today.status) {
    case AttendanceStatus.HADIR:
      return {
        label: today.check_in_time
          ? `Hadir (${today.check_in_time} WIB)`
          : "Hadir",
        detail: today.check_out_time
          ? `Pulang tercatat pukul ${today.check_out_time} WIB`
          : "Kehadiran hari ini sudah tercatat",
        tone: "mint",
      };
    case AttendanceStatus.SAKIT:
      return {
        label: "Sakit",
        detail: "Keterangan sakit hari ini sudah tercatat",
        tone: "butter",
      };
    case AttendanceStatus.IZIN:
      return {
        label: "Izin",
        detail: "Keterangan izin hari ini sudah tercatat",
        tone: "iceBlue",
      };
    case AttendanceStatus.ALPA:
      return {
        label: "Alpa",
        detail: "Belum ada keterangan ketidakhadiran hari ini",
        tone: "danger",
      };
    default:
      return {
        label: "Belum Tercatat",
        detail: "Presensi hari ini belum tersedia",
        tone: "neutral",
      };
  }
}

export default function AttendanceScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;

  const {
    students,
    activeStudent,
    activeStudentId,
    setActiveStudentId,
  } = useAuth();

  const [dashboardData, setDashboardData] =
    useState<StudentDashboardResponse | null>(null);
  const [attendanceList, setAttendanceList] = useState<Attendance[]>([]);
  const [sessionItems, setSessionItems] = useState<SessionAttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [childSheetOpen, setChildSheetOpen] = useState<boolean>(false);

  // Modal Sheet State & Form
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [leaveType, setLeaveType] = useState<"SAKIT" | "IZIN">(LeaveType.SAKIT);
  const initialWibToday = getWibTodayDateStr();
  const [startDate, setStartDate] = useState<string>(initialWibToday);
  const [endDate, setEndDate] = useState<string>(initialWibToday);
  const [reason, setReason] = useState<string>("");
  const [attachmentUrl, setAttachmentUrl] = useState<string>("");
  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"RIWAYAT" | "IZIN">("RIWAYAT");

  const fetchData = useCallback(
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

      try {
        const [dashRes, attRes, leaveRes] = await Promise.all([
          api.getStudentDashboard(activeStudent.id),
          api.getAttendance({ student_id: activeStudent.id }),
          api.getLeaveRequests({ student_id: activeStudent.id }),
        ]);

        setDashboardData(dashRes);
        setAttendanceList(attRes.items || []);
        setSessionItems(attRes.session_items || []);
        setLeaveRequests(leaveRes.items || []);
      } catch (err: any) {
        setErrorMessage(
          err?.message ||
            "Gagal memuat data presensi. Periksa koneksi internet Anda."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeStudent?.id]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { openLeave } = useLocalSearchParams<{ openLeave?: string }>();
  const openLeaveHandledRef = useRef(false);

  const handleOpenModal = useCallback(() => {
    const todayWib = getWibTodayDateStr();
    setLeaveType(LeaveType.SAKIT);
    setStartDate(todayWib);
    setEndDate(todayWib);
    setReason("");
    setAttachmentUrl("");
    setFormErrors({});
    setModalVisible(true);
  }, []);

  useEffect(() => {
    if (openLeave !== "1") {
      openLeaveHandledRef.current = false;
      return;
    }
    if (!loading && Boolean(activeStudent) && !openLeaveHandledRef.current) {
      openLeaveHandledRef.current = true;
      handleOpenModal();
      router.setParams({ openLeave: undefined });
    }
  }, [openLeave, loading, activeStudent, router, handleOpenModal]);

  const handleSubmitLeave = async () => {
    const errors: { [key: string]: string } = {};

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!startDate.trim() || !dateRegex.test(startDate.trim())) {
      errors.startDate =
        "Format tanggal mulai harus YYYY-MM-DD (cth: 2026-11-22)";
    }
    if (!endDate.trim() || !dateRegex.test(endDate.trim())) {
      errors.endDate =
        "Format tanggal selesai harus YYYY-MM-DD (cth: 2026-11-22)";
    }
    if (
      startDate.trim() &&
      endDate.trim() &&
      startDate.trim() > endDate.trim()
    ) {
      errors.endDate =
        "Tanggal selesai tidak boleh lebih awal dari tanggal mulai";
    }

    if (!reason.trim() || reason.trim().length < 3) {
      errors.reason = "Alasan izin wajib diisi minimal 3 karakter";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);

    try {
      if (!activeStudent?.id) return;
      await api.createLeaveRequest({
        student_id: activeStudent.id,
        leave_type: leaveType,
        start_date: startDate.trim(),
        end_date: endDate.trim(),
        reason: reason.trim(),
        attachment_url: attachmentUrl.trim() || undefined,
      });

      setModalVisible(false);
      setActiveSection("IZIN");
      setSuccessBanner(
        `Pengajuan ${
          leaveType === "SAKIT" ? "sakit" : "izin"
        } berhasil dikirim ke wali kelas.`
      );
      setTimeout(() => {
        setSuccessBanner(null);
      }, 5000);

      await fetchData(true);
    } catch (err: any) {
      setFormErrors({
        general:
          err?.message ||
          "Gagal mengirim formulir izin. Silakan coba beberapa saat lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const summary = dashboardData?.attendance_summary || {
    hadir: attendanceList.filter((a) => a.status === AttendanceStatus.HADIR)
      .length,
    sakit: attendanceList.filter((a) => a.status === AttendanceStatus.SAKIT)
      .length,
    izin: attendanceList.filter((a) => a.status === AttendanceStatus.IZIN)
      .length,
    alpa: attendanceList.filter((a) => a.status === AttendanceStatus.ALPA)
      .length,
    percentage:
      attendanceList.length > 0
        ? Math.round(
            (attendanceList.filter((a) => a.status === AttendanceStatus.HADIR)
              .length /
              attendanceList.length) *
              100
          )
        : 100,
  };

  const pendingLeaves = leaveRequests.filter(
    (item) => item.status === LeaveStatus.PENDING
  );
  const isAlpaToday =
    dashboardData?.attendance_today?.status === AttendanceStatus.ALPA;
  const showPriorityBanner = isAlpaToday || pendingLeaves.length > 0;

  const childDisplayLabel = activeStudent
    ? activeStudent.nickname || activeStudent.full_name
    : "";
  const childSubtitle = activeStudent
    ? `${activeStudent.full_name}${
        activeStudent.class_name ? ` · ${activeStudent.class_name}` : ""
      }`
    : "Catatan kehadiran peserta didik";

  const todayStatusMeta = formatTodayStatusLabel(
    dashboardData?.attendance_today ?? null
  );

  const handlePressChildPill = () => {
    if (students.length > 1) {
      setChildSheetOpen(true);
    }
  };

  const renderChildPill = () => {
    if (!activeStudent) return <View />;
    return (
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
          {activeStudent?.class_name ? ` · ${activeStudent.class_name}` : ""}
        </Text>
        {students.length > 1 && (
          <Ionicons
            name="chevron-down"
            size={14}
            color={bento.pastelMutedText}
          />
        )}
      </SpringPressable>
    );
  };

  const renderLeaveActionButton = () => (
    <SpringPressable
      onPress={handleOpenModal}
      disabled={!activeStudent}
      style={[
        styles.headerCtaButton,
        !activeStudent && styles.headerCtaButtonDisabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel="Ajukan izin atau sakit"
    >
      <Ionicons name="add" size={16} color={bento.obsidianForeground} />
      <Text style={styles.headerCtaText}>Ajukan Izin</Text>
    </SpringPressable>
  );

  return (
    <Screen
      scroll={false}
      headerShown={false}
      style={[styles.screen, isTablet && styles.screenDesktop]}
    >
      <ScrollView
        style={[styles.scrollBody, isTablet && styles.scrollBodyDesktop]}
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
            onRefresh={() => fetchData(true)}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Header Responsif: Mobile 2 baris, Tablet 1 baris */}
        <View style={styles.headerContainer}>
          {isTablet ? (
            <View style={styles.headerTopRow}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Presensi
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {childSubtitle}
                </Text>
              </View>
              <View style={styles.headerUtilityGroup}>
                {renderChildPill()}
                {renderLeaveActionButton()}
              </View>
            </View>
          ) : (
            <View style={styles.headerMobileStack}>
              <View style={styles.headerMobileUtilityBar}>
                {renderChildPill()}
                {renderLeaveActionButton()}
              </View>
              <View style={styles.headerMobileTitleBlock}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Presensi
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {childSubtitle}
                </Text>
              </View>
            </View>
          )}
        </View>

        {Boolean(successBanner) && (
          <FadeSlideView offsetY={6} style={styles.successBannerContainer}>
            <Text style={styles.successBannerText}>{successBanner}</Text>
          </FadeSlideView>
        )}

        {/* Main Content Body */}
        {loading ? (
          <StateView
            type="loading"
            message="Memuat catatan presensi peserta didik..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Presensi"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchData()}
          />
        ) : !activeStudent ? (
          <StateView
            type="empty"
            title="Data Siswa Tidak Ditemukan"
            message="Silakan pilih siswa aktif untuk melihat catatan presensi."
            actionLabel="Muat Ulang"
            onAction={() => fetchData()}
          />
        ) : (
          <>
            {/* Priority Decision Banner Obsidian #141416 */}
            {showPriorityBanner && (
              <FadeSlideView offsetY={8}>
                <View style={styles.priorityCard}>
                  <View style={styles.priorityBadge}>
                    <Ionicons
                      name={
                        isAlpaToday
                          ? "alert-circle"
                          : "time-outline"
                      }
                      size={14}
                      color={bento.obsidian}
                    />
                    <Text style={styles.priorityBadgeText}>
                      {isAlpaToday ? "Perlu Tindakan" : "Izin Menunggu"}
                    </Text>
                  </View>

                  <Text style={styles.priorityTitle}>
                    {isAlpaToday
                      ? "Ananda Tercatat Alpa Hari Ini"
                      : `${pendingLeaves.length} Pengajuan Izin Menunggu Persetujuan`}
                  </Text>

                  <Text style={styles.priorityDescription}>
                    {isAlpaToday
                      ? "Kirimkan keterangan izin atau sakit sekarang agar catatan kehadiran hari ini segera diperbarui oleh wali kelas."
                      : "Pengajuan izin sudah diteruskan ke wali kelas. Anda tetap dapat mengirim pengajuan tambahan bila diperlukan."}
                  </Text>

                  <View style={styles.priorityActionRow}>
                    <SpringPressable
                      onPress={handleOpenModal}
                      style={styles.priorityPrimaryButton}
                      accessibilityRole="button"
                      accessibilityLabel="Ajukan izin atau sakit sekarang"
                    >
                      <Ionicons
                        name="document-text-outline"
                        size={16}
                        color={bento.obsidian}
                      />
                      <Text style={styles.priorityPrimaryButtonText}>
                        Ajukan Izin
                      </Text>
                    </SpringPressable>

                    {!isAlpaToday && pendingLeaves.length > 0 && (
                      <SpringPressable
                        onPress={() => setActiveSection("IZIN")}
                        style={styles.prioritySecondaryButton}
                        accessibilityRole="button"
                        accessibilityLabel="Lihat daftar pengajuan izin"
                      >
                        <Text style={styles.prioritySecondaryButtonText}>
                          Lihat Pengajuan
                        </Text>
                      </SpringPressable>
                    )}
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
              {/* Kolom Kiri: Ringkasan Metrik + Status Hari Ini */}
              <View
                style={isTablet ? styles.leftTabletCol : styles.mobileFullCol}
              >
                <StaggerItem index={0} style={styles.sectionContainer}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>
                      Ringkasan Kehadiran
                    </Text>
                    <View style={styles.rateBadge}>
                      <Text style={styles.rateBadgeText}>
                        {summary.percentage}% Hadir
                      </Text>
                    </View>
                  </View>

                  {/* Grid Metrik 2x2 Seimbang */}
                  <View style={styles.metricsGrid}>
                    <View style={styles.metricsRow}>
                      <View
                        style={[
                          styles.metricTile,
                          isTablet && styles.metricTileTablet,
                          { backgroundColor: bento.mint },
                        ]}
                      >
                        <View style={styles.metricTopRow}>
                          <Text
                            style={[
                              styles.metricLabel,
                              { color: bento.mintText },
                            ]}
                            numberOfLines={1}
                          >
                            Hadir
                          </Text>
                          <Ionicons
                            name="checkmark-circle-outline"
                            size={16}
                            color={bento.mintText}
                          />
                        </View>
                        <Text style={styles.metricValue} numberOfLines={1}>
                          {summary.hadir} Hari
                        </Text>
                        <Text
                          style={[
                            styles.metricSub,
                            { color: bento.mintText },
                          ]}
                          numberOfLines={1}
                        >
                          {summary.percentage}% tingkat hadir
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.metricTile,
                          isTablet && styles.metricTileTablet,
                          { backgroundColor: bento.butter },
                        ]}
                      >
                        <View style={styles.metricTopRow}>
                          <Text
                            style={[
                              styles.metricLabel,
                              { color: bento.butterText },
                            ]}
                            numberOfLines={1}
                          >
                            Sakit
                          </Text>
                          <Ionicons
                            name="medkit-outline"
                            size={16}
                            color={bento.butterText}
                          />
                        </View>
                        <Text style={styles.metricValue} numberOfLines={1}>
                          {summary.sakit} Hari
                        </Text>
                        <Text
                          style={[
                            styles.metricSub,
                            { color: bento.butterText },
                          ]}
                          numberOfLines={1}
                        >
                          Izin medis
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metricsRow}>
                      <View
                        style={[
                          styles.metricTile,
                          isTablet && styles.metricTileTablet,
                          { backgroundColor: bento.iceBlue },
                        ]}
                      >
                        <View style={styles.metricTopRow}>
                          <Text
                            style={[
                              styles.metricLabel,
                              { color: bento.iceBlueText },
                            ]}
                            numberOfLines={1}
                          >
                            Izin
                          </Text>
                          <Ionicons
                            name="calendar-outline"
                            size={16}
                            color={bento.iceBlueText}
                          />
                        </View>
                        <Text style={styles.metricValue} numberOfLines={1}>
                          {summary.izin} Hari
                        </Text>
                        <Text
                          style={[
                            styles.metricSub,
                            { color: bento.iceBlueText },
                          ]}
                          numberOfLines={1}
                        >
                          Dispensasi
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.metricTile,
                          isTablet && styles.metricTileTablet,
                          {
                            backgroundColor:
                              summary.alpa > 0
                                ? shadcn.status.danger.bg
                                : bento.pillSurface,
                          },
                        ]}
                      >
                        <View style={styles.metricTopRow}>
                          <Text
                            style={[
                              styles.metricLabel,
                              {
                                color:
                                  summary.alpa > 0
                                    ? shadcn.status.danger.text
                                    : bento.pastelMutedText,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            Alpa
                          </Text>
                          <Ionicons
                            name="alert-circle-outline"
                            size={16}
                            color={
                              summary.alpa > 0
                                ? shadcn.status.danger.text
                                : bento.pastelMutedText
                            }
                          />
                        </View>
                        <Text style={styles.metricValue} numberOfLines={1}>
                          {summary.alpa} Hari
                        </Text>
                        <Text
                          style={[
                            styles.metricSub,
                            {
                              color:
                                summary.alpa > 0
                                  ? shadcn.status.danger.text
                                  : bento.pastelMutedText,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {summary.alpa > 0 ? "Perlu konfirmasi" : "Nihil"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Kartu Status Hari Ini */}
                  <View style={styles.todayStatusCard}>
                    <View style={styles.todayStatusTop}>
                      <Text style={styles.todayStatusEyebrow}>
                        Status Hari Ini
                      </Text>
                      <View
                        style={[
                          styles.todayStatusPill,
                          todayStatusMeta.tone === "mint" && {
                            backgroundColor: bento.mint,
                          },
                          todayStatusMeta.tone === "butter" && {
                            backgroundColor: bento.butter,
                          },
                          todayStatusMeta.tone === "iceBlue" && {
                            backgroundColor: bento.iceBlue,
                          },
                          todayStatusMeta.tone === "danger" && {
                            backgroundColor: shadcn.status.danger.bg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.todayStatusPillText,
                            todayStatusMeta.tone === "mint" && {
                              color: bento.mintText,
                            },
                            todayStatusMeta.tone === "butter" && {
                              color: bento.butterText,
                            },
                            todayStatusMeta.tone === "iceBlue" && {
                              color: bento.iceBlueText,
                            },
                            todayStatusMeta.tone === "danger" && {
                              color: shadcn.status.danger.text,
                            },
                          ]}
                        >
                          {todayStatusMeta.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.todayStatusDetail}>
                      {todayStatusMeta.detail}
                    </Text>
                  </View>
                </StaggerItem>
              </View>

              {/* Kolom Kanan: Segmented Tabs & Riwayat / Pengajuan Izin */}
              <View
                style={isTablet ? styles.rightTabletCol : styles.mobileFullCol}
              >
                <StaggerItem index={1} style={styles.sectionContainer}>
                  <Tabs
                    value={activeSection}
                    onValueChange={(val) =>
                      setActiveSection(val as "RIWAYAT" | "IZIN")
                    }
                    items={[
                      {
                        value: "RIWAYAT",
                        label: "Riwayat",
                        count:
                          attendanceList.length > 0
                            ? attendanceList.length
                            : undefined,
                      },
                      {
                        value: "IZIN",
                        label: "Pengajuan Izin",
                        count:
                          leaveRequests.length > 0
                            ? leaveRequests.length
                            : undefined,
                      },
                    ]}
                  />

                  <FadeSlideView
                    transitionKey={activeSection}
                    offsetY={8}
                    style={styles.sectionContainer}
                  >
                    {activeSection === "RIWAYAT" ? (
                      <>
                        {sessionItems.length > 0 && (
                          <>
                            <View style={styles.listHeaderBlock}>
                              <Text style={styles.sectionHeading}>
                                Presensi per Jam Pelajaran
                              </Text>
                              <Text style={styles.sectionSubheading}>
                                Rincian kehadiran per mata pelajaran
                              </Text>
                            </View>

                            <View style={styles.listCard}>
                              {sessionItems.map((si, idx) => {
                                const formattedDate = formatWibDate(si.date, {
                                  includeDay: true,
                                  shortMonth: true,
                                });

                                const iconName =
                                  si.status === AttendanceStatus.HADIR
                                    ? "checkmark-circle-outline"
                                    : si.status === AttendanceStatus.SAKIT
                                    ? "medkit-outline"
                                    : si.status === AttendanceStatus.IZIN
                                    ? "calendar-outline"
                                    : "alert-circle-outline";

                                const tone =
                                  si.status === AttendanceStatus.HADIR
                                    ? "success"
                                    : si.status === AttendanceStatus.SAKIT
                                    ? "warning"
                                    : si.status === AttendanceStatus.IZIN
                                    ? "info"
                                    : "danger";

                                const statusText =
                                  si.status === AttendanceStatus.HADIR
                                    ? "Hadir"
                                    : si.status === AttendanceStatus.SAKIT
                                    ? "Sakit"
                                    : si.status === AttendanceStatus.IZIN
                                    ? "Izin"
                                    : "Alpa";

                                return (
                                  <React.Fragment key={si.id}>
                                    {idx > 0 && <Separator />}
                                    <DarkIconRow
                                      icon={iconName}
                                      title={si.subject}
                                      subtitle={`${formattedDate} · ${si.start_time} - ${si.end_time} WIB · ${si.teacher_name}${
                                        si.notes ? ` · ${si.notes}` : ""
                                      }`}
                                      rightPrimary={statusText}
                                      rightSecondary="Per Jam"
                                      rightSecondaryTone={tone}
                                      accessibilityLabel={`Presensi ${si.subject} tanggal ${formattedDate}: ${statusText}`}
                                    />
                                  </React.Fragment>
                                );
                              })}
                            </View>
                          </>
                        )}

                        <View
                          style={[
                            styles.listHeaderBlock,
                            sessionItems.length > 0 && { marginTop: spacing.sm },
                          ]}
                        >
                          <Text style={styles.sectionHeading}>
                            Riwayat Presensi Harian
                          </Text>
                          <Text style={styles.sectionSubheading}>
                            Catatan absensi harian kelas
                          </Text>
                        </View>

                        <View style={styles.listCard}>
                          {attendanceList.length === 0 ? (
                            <View style={styles.emptyInlineRow}>
                              <Text style={styles.emptyInlineText}>
                                Catatan absensi harian peserta didik belum
                                terekam bulan ini.
                              </Text>
                            </View>
                          ) : (
                            attendanceList.map((att, idx) => {
                              const formattedDate = formatWibDate(att.date, {
                                includeDay: true,
                              });

                              const iconName =
                                att.status === AttendanceStatus.HADIR
                                  ? "checkmark-circle-outline"
                                  : att.status === AttendanceStatus.SAKIT
                                  ? "medkit-outline"
                                  : att.status === AttendanceStatus.IZIN
                                  ? "calendar-outline"
                                  : "alert-circle-outline";

                              const tone =
                                att.status === AttendanceStatus.HADIR
                                  ? "success"
                                  : att.status === AttendanceStatus.SAKIT
                                  ? "warning"
                                  : att.status === AttendanceStatus.IZIN
                                  ? "info"
                                  : "danger";

                              return (
                                <React.Fragment key={att.id}>
                                  {idx > 0 && <Separator />}
                                  <DarkIconRow
                                    icon={iconName}
                                    title={formattedDate}
                                    subtitle={`Masuk: ${
                                      att.check_in_time
                                        ? `${att.check_in_time} WIB`
                                        : "-"
                                    } · Pulang: ${
                                      att.check_out_time
                                        ? `${att.check_out_time} WIB`
                                        : "-"
                                    } · ${att.notes || "Sesuai jadwal"}`}
                                    rightPrimary={
                                      att.status === AttendanceStatus.HADIR
                                        ? "Hadir"
                                        : att.status === AttendanceStatus.SAKIT
                                        ? "Sakit"
                                        : att.status === AttendanceStatus.IZIN
                                        ? "Izin"
                                        : "Alpa"
                                    }
                                    rightSecondary={
                                      att.status === AttendanceStatus.HADIR
                                        ? "Tepat Waktu"
                                        : "Tercatat"
                                    }
                                    rightSecondaryTone={tone}
                                    accessibilityLabel={`Presensi tanggal ${formattedDate}: ${att.status}`}
                                  />
                                </React.Fragment>
                              );
                            })
                          )}
                        </View>
                      </>
                    ) : (
                      <>
                        <View style={styles.listHeaderBlock}>
                          <Text style={styles.sectionHeading}>
                            Status Pengajuan Izin
                          </Text>
                          <Text style={styles.sectionSubheading}>
                            {leaveRequests.length} permohonan diajukan
                          </Text>
                        </View>

                        <View style={styles.listCard}>
                          {leaveRequests.length === 0 ? (
                            <View style={styles.emptyInlineRow}>
                              <Text style={styles.emptyInlineText}>
                                Belum ada riwayat permohonan izin atau sakit
                                yang diajukan.
                              </Text>
                            </View>
                          ) : (
                            leaveRequests.map((item, idx) => {
                              const isSakit =
                                item.leave_type === LeaveType.SAKIT;
                              const dateRange =
                                item.start_date === item.end_date
                                  ? formatWibDate(item.start_date, {
                                      includeDay: true,
                                      shortMonth: true,
                                    })
                                  : `${formatWibDate(item.start_date, {
                                      shortMonth: true,
                                    })} sampai ${formatWibDate(item.end_date, {
                                      includeDay: true,
                                      shortMonth: true,
                                    })}`;

                              const statusLabel =
                                item.status === "APPROVED"
                                  ? "Disetujui"
                                  : item.status === "REJECTED"
                                  ? "Ditolak"
                                  : "Menunggu";

                              const statusTone =
                                item.status === "APPROVED"
                                  ? "success"
                                  : item.status === "REJECTED"
                                  ? "danger"
                                  : "warning";

                              return (
                                <React.Fragment key={item.id}>
                                  {idx > 0 && <Separator />}
                                  <DarkIconRow
                                    icon={
                                      isSakit
                                        ? "medkit-outline"
                                        : "calendar-outline"
                                    }
                                    title={
                                      isSakit ? "Izin Sakit" : "Izin Keperluan"
                                    }
                                    subtitle={`${dateRange} · ${item.reason}${
                                      item.review_notes
                                        ? ` (Catatan: ${item.review_notes})`
                                        : ""
                                    }`}
                                    rightPrimary={statusLabel}
                                    rightSecondary={
                                      item.status === "APPROVED"
                                        ? "Terkonfirmasi"
                                        : item.status === "REJECTED"
                                        ? "Perlu revisi"
                                        : "Ditinjau guru"
                                    }
                                    rightSecondaryTone={statusTone}
                                    accessibilityLabel={`Pengajuan ${
                                      isSakit ? "sakit" : "izin"
                                    }: ${statusLabel}, tanggal ${dateRange}`}
                                  />
                                </React.Fragment>
                              );
                            })
                          )}
                        </View>
                      </>
                    )}
                  </FadeSlideView>
                </StaggerItem>
              </View>
            </View>
          </>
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

      {/* Floating Card Formulir Pengajuan Izin */}
      <Sheet
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Formulir Izin atau Sakit"
        variant="floating"
      >
        <View style={styles.modalBody}>
          <View style={styles.studentTargetBox}>
            <Text style={styles.studentTargetLabel}>Nama Peserta Didik:</Text>
            <Text style={styles.studentTargetName}>
              {activeStudent?.full_name} ({activeStudent?.class_name || "Kelas"})
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Label required>Jenis Pengajuan</Label>
            <Tabs
              value={leaveType}
              onValueChange={(val) => setLeaveType(val as "SAKIT" | "IZIN")}
              items={[
                { value: LeaveType.SAKIT, label: "Sakit" },
                { value: LeaveType.IZIN, label: "Izin Keperluan" },
              ]}
            />
          </View>

          <View style={width >= 440 ? styles.dateFieldsRow : undefined}>
            <View style={[styles.formGroup, width >= 440 && styles.dateFieldCol]}>
              <Label required>Tanggal Mulai (WIB)</Label>
              <Input
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
                error={formErrors.startDate}
                helperText="Format: YYYY-MM-DD"
                accessibilityLabel="Input tanggal mulai izin"
              />
            </View>

            <View style={[styles.formGroup, width >= 440 && styles.dateFieldCol]}>
              <Label required>Tanggal Selesai (WIB)</Label>
              <Input
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
                error={formErrors.endDate}
                helperText="Samakan jika 1 hari"
                accessibilityLabel="Input tanggal selesai izin"
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Label required>Alasan Lengkap</Label>
            <Input
              value={reason}
              onChangeText={setReason}
              placeholder="Jelaskan alasan izin atau gejala sakit anak..."
              multiline
              numberOfLines={3}
              error={formErrors.reason}
              helperText="Minimal 3 karakter agar wali kelas memahami kondisi anak."
              accessibilityLabel="Input alasan izin lengkap"
            />
          </View>

          <View style={styles.formGroup}>
            <Label>Keterangan Surat atau Tautan Dokumen (Opsional)</Label>
            <Input
              value={attachmentUrl}
              onChangeText={setAttachmentUrl}
              placeholder="Tautan foto surat dokter atau keterangan..."
              helperText="Opsional. Cantumkan keterangan surat dokter jika sakit lebih dari 2 hari."
              accessibilityLabel="Input tautan dokumen atau surat dokter"
            />
          </View>

          {Boolean(formErrors.general) && (
            <Alert
              variant="destructive"
              description={formErrors.general}
              style={styles.modalAlert}
            />
          )}

          <View style={styles.modalSubmitWrapper}>
            <Button
              title="Kirim Pengajuan Izin"
              onPress={handleSubmitLeave}
              loading={submitting}
              variant="default"
              size="lg"
              style={styles.submitBtn}
              accessibilityLabel="Kirimkan permohonan izin ke wali kelas"
            />
          </View>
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
    backgroundColor: bento.warmCanvas,
  },
  scrollBody: {
    flex: 1,
  },
  scrollBodyDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  scrollContent: {
    flexGrow: 1,
    gap: layout.bentoGap,
  },
  scrollContentTablet: {
    width: "100%",
    maxWidth: 960,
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
  headerMobileTitleBlock: {
    gap: 2,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 16,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 180,
  },
  headerTitle: {
    fontSize: typography.size.xxl,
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
    minWidth: 0,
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
  },
  childHeaderDotText: {
    fontSize: 11,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  childHeaderText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    flexShrink: 1,
  },
  headerCtaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    gap: 6,
  },
  headerCtaButtonDisabled: {
    opacity: 0.45,
  },
  headerCtaText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  successBannerContainer: {
    backgroundColor: shadcn.status.success.bg,
    borderWidth: 1,
    borderColor: shadcn.status.success.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  successBannerText: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    fontFamily: typography.family.medium,
    color: shadcn.status.success.text,
  },
  priorityCard: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    gap: spacing.sm,
    overflow: "hidden",
  },
  priorityBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: bento.creamBadge,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  priorityBadgeText: {
    fontSize: 11,
    fontFamily: typography.family.semibold,
    color: bento.obsidian,
  },
  priorityTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.snug,
  },
  priorityDescription: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  priorityActionRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: 4,
  },
  priorityPrimaryButton: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  priorityPrimaryButtonText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  prioritySecondaryButton: {
    flex: 1,
    minWidth: 0,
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
  prioritySecondaryButtonText: {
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
  leftTabletCol: {
    flex: 1,
    minWidth: 0,
    gap: layout.bentoGap,
  },
  rightTabletCol: {
    flex: 1.25,
    minWidth: 0,
    gap: layout.bentoGap,
  },
  mobileFullCol: {
    width: "100%",
    gap: layout.bentoGap,
  },
  sectionContainer: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  listHeaderBlock: {
    gap: 2,
  },
  sectionHeading: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  sectionSubheading: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  rateBadge: {
    backgroundColor: bento.obsidian,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  rateBadgeText: {
    fontSize: 11,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.obsidianForeground,
  },
  metricsGrid: {
    gap: 10,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  metricTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 104,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    justifyContent: "space-between",
    overflow: "hidden",
    gap: 4,
  },
  metricTileTablet: {
    minHeight: 92,
    padding: 14,
  },
  metricTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  metricLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    flexShrink: 1,
  },
  metricValue: {
    fontSize: typography.size.xl,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  metricSub: {
    fontSize: 11,
    fontFamily: typography.family.medium,
  },
  todayStatusCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.lg,
    gap: 6,
    overflow: "hidden",
  },
  todayStatusTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  todayStatusEyebrow: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.pastelMutedText,
  },
  todayStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
  },
  todayStatusPillText: {
    fontSize: 11,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  todayStatusDetail: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  listCard: {
    width: "100%",
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    overflow: "hidden",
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
  modalBody: {
    paddingVertical: spacing.md,
  },
  studentTargetBox: {
    backgroundColor: bento.iceBlue,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  studentTargetLabel: {
    fontSize: 11,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  studentTargetName: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    marginTop: 2,
  },
  formGroup: {
    marginBottom: spacing.md,
  },
  dateFieldsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  dateFieldCol: {
    flex: 1,
    minWidth: 0,
  },
  modalAlert: {
    marginBottom: spacing.md,
  },
  modalSubmitWrapper: {
    marginTop: spacing.md,
  },
  submitBtn: {
    width: "100%",
  },
});
