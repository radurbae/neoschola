import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator,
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
  StepTrack,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import { AttachmentPickerField } from "../../components/AttachmentPickerField";
import { AttachmentViewerModal } from "../../components/AttachmentViewerModal";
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

const KALENDER_HARI_SINGKAT = [
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
  "Min",
] as const;

const SESSION_ROLLUP_PRIORITY: Record<AttendanceStatus, number> = {
  ALPA: 0,
  SAKIT: 1,
  IZIN: 2,
  HADIR: 3,
};

interface CalendarCell {
  dateStr: string;
  day: number;
  isWeekend: boolean;
}

interface MergedDayAttendance {
  date: string;
  status: AttendanceStatus;
  dailyRecord: Attendance | null;
  sessions: SessionAttendanceRecord[];
}

function shiftMonthStr(monthStr: string, delta: number): string {
  const year = Number(monthStr.slice(0, 4));
  const monthIdx = Number(monthStr.slice(5, 7)) - 1;
  const shifted = new Date(Date.UTC(year, monthIdx + delta, 1));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthLabel(monthStr: string): string {
  const year = Number(monthStr.slice(0, 4));
  const monthIdx = Number(monthStr.slice(5, 7)) - 1;
  const name = BULAN_LENGKAP_ID[monthIdx] || monthStr;
  return `${name} ${year}`;
}

function isWeekendDateStr(dateStr: string): boolean {
  const year = Number(dateStr.slice(0, 4));
  const monthIdx = Number(dateStr.slice(5, 7)) - 1;
  const day = Number(dateStr.slice(8, 10));
  const utcDay = new Date(Date.UTC(year, monthIdx, day)).getUTCDay();
  return utcDay === 0 || utcDay === 6;
}

function buildMonthWeeks(monthStr: string): Array<Array<CalendarCell | null>> {
  const year = Number(monthStr.slice(0, 4));
  const monthIdx = Number(monthStr.slice(5, 7)) - 1;
  const firstDay = new Date(Date.UTC(year, monthIdx, 1));
  const leadingEmpty = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

  const flat: Array<CalendarCell | null> = Array.from(
    { length: leadingEmpty },
    () => null
  );
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${monthStr}-${String(day).padStart(2, "0")}`;
    const utcDay = new Date(Date.UTC(year, monthIdx, day)).getUTCDay();
    flat.push({ dateStr, day, isWeekend: utcDay === 0 || utcDay === 6 });
  }
  while (flat.length % 7 !== 0) {
    flat.push(null);
  }

  const weeks: Array<Array<CalendarCell | null>> = [];
  for (let i = 0; i < flat.length; i += 7) {
    weeks.push(flat.slice(i, i + 7));
  }
  return weeks;
}

function buildDayAttendanceMap(
  attendanceList: Attendance[],
  sessionItems: SessionAttendanceRecord[]
): Map<string, MergedDayAttendance> {
  const dailyByDate = new Map<string, Attendance>();
  for (const item of attendanceList) {
    const dateKey = item.date.slice(0, 10);
    if (!dailyByDate.has(dateKey)) {
      dailyByDate.set(dateKey, item);
    }
  }

  const sessionsByDate = new Map<string, SessionAttendanceRecord[]>();
  for (const si of sessionItems) {
    const dateKey = si.date.slice(0, 10);
    const existing = sessionsByDate.get(dateKey);
    if (existing) {
      existing.push(si);
    } else {
      sessionsByDate.set(dateKey, [si]);
    }
  }

  const allDates = new Set<string>([
    ...dailyByDate.keys(),
    ...sessionsByDate.keys(),
  ]);
  const merged = new Map<string, MergedDayAttendance>();

  for (const dateKey of allDates) {
    const dailyRecord = dailyByDate.get(dateKey) ?? null;
    const sessions = (sessionsByDate.get(dateKey) ?? [])
      .slice()
      .sort((a, b) => a.start_time.localeCompare(b.start_time));

    const status = dailyRecord
      ? dailyRecord.status
      : sessions.reduce<AttendanceStatus>(
          (acc, cur) =>
            SESSION_ROLLUP_PRIORITY[cur.status] < SESSION_ROLLUP_PRIORITY[acc]
              ? cur.status
              : acc,
          sessions[0].status
        );

    merged.set(dateKey, { date: dateKey, status, dailyRecord, sessions });
  }

  return merged;
}

function findLatestMatchingDate(
  dayMap: Map<string, MergedDayAttendance>,
  status: AttendanceStatus
): string | null {
  let latest: string | null = null;
  for (const [dateKey, entry] of dayMap.entries()) {
    if (entry.status === status && (!latest || dateKey > latest)) {
      latest = dateKey;
    }
  }
  return latest;
}

function pickInitialSelectedDate(
  monthStr: string,
  dayMap: Map<string, MergedDayAttendance>,
  todayWib: string,
  statusFilter: "ALL" | AttendanceStatus
): string {
  const currentMonthWib = todayWib.slice(0, 7);
  let chosen: string;
  if (monthStr === currentMonthWib && dayMap.has(todayWib)) {
    chosen = todayWib;
  } else if (dayMap.size > 0) {
    let latest = "";
    for (const dateKey of dayMap.keys()) {
      if (dateKey > latest) latest = dateKey;
    }
    chosen = latest;
  } else {
    chosen = monthStr === currentMonthWib ? todayWib : `${monthStr}-01`;
  }

  if (statusFilter !== "ALL" && dayMap.get(chosen)?.status !== statusFilter) {
    const matched = findLatestMatchingDate(dayMap, statusFilter);
    if (matched) return matched;
  }
  return chosen;
}

function getStatusVisual(status: AttendanceStatus | null): {
  label: string;
  bg: string;
  text: string;
} {
  switch (status) {
    case AttendanceStatus.HADIR:
      return { label: "Hadir", bg: bento.mint, text: bento.mintText };
    case AttendanceStatus.SAKIT:
      return { label: "Sakit", bg: bento.butter, text: bento.butterText };
    case AttendanceStatus.IZIN:
      return { label: "Izin", bg: bento.iceBlue, text: bento.iceBlueText };
    case AttendanceStatus.ALPA:
      return {
        label: "Alpa",
        bg: shadcn.status.danger.bg,
        text: shadcn.status.danger.text,
      };
    default:
      return {
        label: "Belum Tercatat",
        bg: bento.pillSurface,
        text: bento.pastelMutedText,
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
  const [monthLoading, setMonthLoading] = useState<boolean>(false);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [childSheetOpen, setChildSheetOpen] = useState<boolean>(false);

  const initialWibToday = getWibTodayDateStr();
  const initialWibMonth = initialWibToday.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(initialWibMonth);
  const [selectedDate, setSelectedDate] = useState<string>(initialWibToday);
  const [statusFilter, setStatusFilter] = useState<"ALL" | AttendanceStatus>("ALL");

  // Modal Sheet State & Form
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [leaveType, setLeaveType] = useState<"SAKIT" | "IZIN">(LeaveType.SAKIT);
  const [startDate, setStartDate] = useState<string>(initialWibToday);
  const [endDate, setEndDate] = useState<string>(initialWibToday);
  const [reason, setReason] = useState<string>("");
  const [attachmentUrl, setAttachmentUrl] = useState<string>("");
  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"RIWAYAT" | "IZIN">("RIWAYAT");
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(
    null
  );

  const studentReqIdRef = useRef(0);
  const monthReqIdRef = useRef(0);
  const statusFilterRef = useRef(statusFilter);
  statusFilterRef.current = statusFilter;

  const fetchStudentContext = useCallback(
    async (isRefresh = false) => {
      if (!activeStudent?.id) {
        setLoading(false);
        return;
      }

      const reqId = ++studentReqIdRef.current;
      if (!isRefresh) {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const [dashRes, leaveRes] = await Promise.all([
          api.getStudentDashboard(activeStudent.id),
          api.getLeaveRequests({ student_id: activeStudent.id }),
        ]);
        if (reqId !== studentReqIdRef.current) return;

        setDashboardData(dashRes);
        setLeaveRequests(leaveRes.items || []);
      } catch (err: any) {
        if (reqId !== studentReqIdRef.current) return;
        setErrorMessage(
          err?.message ||
            "Gagal memuat data presensi. Periksa koneksi internet Anda."
        );
      } finally {
        if (reqId === studentReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [activeStudent?.id]
  );

  const fetchMonthAttendance = useCallback(
    async (opts?: { preserveSelection?: boolean }) => {
      if (!activeStudent?.id) {
        setAttendanceList([]);
        setSessionItems([]);
        setMonthLoading(false);
        return;
      }

      const reqId = ++monthReqIdRef.current;
      if (!opts?.preserveSelection) {
        setAttendanceList([]);
        setSessionItems([]);
        setSelectedDate((prev) =>
          prev.startsWith(`${selectedMonth}-`)
            ? prev
            : selectedMonth === getWibTodayDateStr().slice(0, 7)
            ? getWibTodayDateStr()
            : `${selectedMonth}-01`
        );
      }
      setMonthLoading(true);
      setMonthError(null);

      try {
        const attRes = await api.getAttendance({
          student_id: activeStudent.id,
          month: selectedMonth,
        });
        if (reqId !== monthReqIdRef.current) return;

        const nextItems = attRes.items || [];
        const nextSessions = attRes.session_items || [];
        setAttendanceList(nextItems);
        setSessionItems(nextSessions);

        if (!opts?.preserveSelection) {
          const nextMap = buildDayAttendanceMap(nextItems, nextSessions);
          const nextSelected = pickInitialSelectedDate(
            selectedMonth,
            nextMap,
            getWibTodayDateStr(),
            statusFilterRef.current
          );
          setSelectedDate(nextSelected);
        }
      } catch (err: any) {
        if (reqId !== monthReqIdRef.current) return;
        setMonthError(
          err?.message || "Gagal memuat riwayat presensi bulan ini."
        );
      } finally {
        if (reqId === monthReqIdRef.current) {
          setMonthLoading(false);
        }
      }
    },
    [activeStudent?.id, selectedMonth]
  );

  const handleRefresh = useCallback(async () => {
    if (!activeStudent?.id) return;
    setRefreshing(true);
    try {
      await Promise.all([
        fetchStudentContext(true),
        fetchMonthAttendance({ preserveSelection: true }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [activeStudent?.id, fetchStudentContext, fetchMonthAttendance]);

  useEffect(() => {
    setStatusFilter("ALL");
    setAttendanceList([]);
    setSessionItems([]);
    fetchStudentContext(false);
  }, [fetchStudentContext]);

  useEffect(() => {
    fetchMonthAttendance({ preserveSelection: false });
  }, [fetchMonthAttendance]);

  const { openLeave } = useLocalSearchParams<{ openLeave?: string }>();
  const openLeaveHandledRef = useRef(false);

  const handleOpenModal = useCallback((prefillDate?: string) => {
    const targetDate =
      typeof prefillDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(prefillDate)
        ? prefillDate
        : getWibTodayDateStr();
    setLeaveType(LeaveType.SAKIT);
    setStartDate(targetDate);
    setEndDate(targetDate);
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

      await handleRefresh();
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

  const dayMap = useMemo(
    () => buildDayAttendanceMap(attendanceList, sessionItems),
    [attendanceList, sessionItems]
  );

  const monthWeeks = useMemo(
    () => buildMonthWeeks(selectedMonth),
    [selectedMonth]
  );

  const summary = useMemo(() => {
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;

    for (const day of dayMap.values()) {
      switch (day.status) {
        case AttendanceStatus.HADIR:
          hadir += 1;
          break;
        case AttendanceStatus.SAKIT:
          sakit += 1;
          break;
        case AttendanceStatus.IZIN:
          izin += 1;
          break;
        case AttendanceStatus.ALPA:
          alpa += 1;
          break;
      }
    }

    const total = hadir + sakit + izin + alpa;
    return {
      hadir,
      sakit,
      izin,
      alpa,
      total,
      percentage: total > 0 ? Math.round((hadir / total) * 100) : null,
    };
  }, [dayMap]);

  const todayWib = getWibTodayDateStr();
  const currentMonthWib = todayWib.slice(0, 7);
  const selectedMonthLabel = formatMonthLabel(selectedMonth);
  const selectedDayRecord = dayMap.get(selectedDate) ?? null;
  const selectedDayLeaves = useMemo(
    () =>
      leaveRequests.filter(
        (lr) => lr.start_date <= selectedDate && lr.end_date >= selectedDate
      ),
    [leaveRequests, selectedDate]
  );

  const handleSelectStatusFilter = (nextFilter: "ALL" | AttendanceStatus) => {
    setStatusFilter(nextFilter);
    if (nextFilter !== "ALL" && dayMap.get(selectedDate)?.status !== nextFilter) {
      const matched = findLatestMatchingDate(dayMap, nextFilter);
      if (matched) {
        setSelectedDate(matched);
      }
    }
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
      onPress={() => handleOpenModal()}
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

  const isNextMonthDisabled = selectedMonth >= currentMonthWib;
  const selectedDayVisual = getStatusVisual(selectedDayRecord?.status ?? null);
  const selectedIsToday = selectedDate === todayWib;
  const selectedIsWeekend = isWeekendDateStr(selectedDate);
  const hasBlockingLeave = selectedDayLeaves.some(
    (lr) =>
      lr.status === LeaveStatus.PENDING || lr.status === LeaveStatus.APPROVED
  );
  const canQuickRequestLeave =
    !hasBlockingLeave &&
    (selectedDayRecord?.status === AttendanceStatus.ALPA ||
      (!selectedDayRecord && !selectedIsWeekend && selectedDate <= todayWib));

  const filterOptions: Array<{
    value: "ALL" | AttendanceStatus;
    label: string;
    count: number;
  }> = [
    { value: "ALL", label: "Semua", count: summary.total },
    { value: AttendanceStatus.HADIR, label: "Hadir", count: summary.hadir },
    { value: AttendanceStatus.SAKIT, label: "Sakit", count: summary.sakit },
    { value: AttendanceStatus.IZIN, label: "Izin", count: summary.izin },
    { value: AttendanceStatus.ALPA, label: "Alpa", count: summary.alpa },
  ];
  const activeFilterOption = filterOptions.find(
    (opt) => opt.value === statusFilter
  );
  const showEmptyFilterNotice =
    !monthLoading &&
    !monthError &&
    statusFilter !== "ALL" &&
    (activeFilterOption?.count ?? 0) === 0;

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
            onRefresh={handleRefresh}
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
            onAction={() => {
              fetchStudentContext(false);
              fetchMonthAttendance({ preserveSelection: false });
            }}
          />
        ) : !activeStudent ? (
          <StateView
            type="empty"
            title="Data Siswa Tidak Ditemukan"
            message="Silakan pilih siswa aktif untuk melihat catatan presensi."
            actionLabel="Muat Ulang"
            onAction={() => {
              fetchStudentContext(false);
              fetchMonthAttendance({ preserveSelection: false });
            }}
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
                      onPress={() => handleOpenModal()}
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
                    <View style={styles.listHeaderBlock}>
                      <Text style={styles.sectionHeading}>
                        Ringkasan Kehadiran
                      </Text>
                      <Text style={styles.sectionSubheading}>
                        {selectedMonthLabel}
                      </Text>
                    </View>
                    <View style={styles.rateBadge}>
                      <Text style={styles.rateBadgeText}>
                        {summary.percentage !== null
                          ? `${summary.percentage}% Hadir`
                          : "-" }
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
                          {summary.percentage !== null
                            ? `${summary.percentage}% tingkat hadir`
                            : "Belum ada catatan"}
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
                        count: summary.total > 0 ? summary.total : undefined,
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
                        {/* Kalender Bulanan Interaktif */}
                        <View style={styles.calendarCard}>
                          <View style={styles.calendarHeader}>
                            <SpringPressable
                              onPress={() =>
                                setSelectedMonth((m) => shiftMonthStr(m, -1))
                              }
                              style={styles.calendarNavBtn}
                              accessibilityRole="button"
                              accessibilityLabel="Bulan sebelumnya"
                            >
                              <Ionicons
                                name="chevron-back"
                                size={18}
                                color={shadcn.foreground}
                              />
                            </SpringPressable>

                            <View style={styles.calendarTitleGroup}>
                              <View style={styles.calendarTitleRow}>
                                <Text
                                  style={styles.calendarTitle}
                                  numberOfLines={1}
                                >
                                  {selectedMonthLabel}
                                </Text>
                                {monthLoading && (
                                  <ActivityIndicator
                                    size="small"
                                    color={bento.obsidian}
                                  />
                                )}
                              </View>
                              {selectedMonth !== currentMonthWib && (
                                <SpringPressable
                                  onPress={() =>
                                    setSelectedMonth(currentMonthWib)
                                  }
                                  style={styles.todayJumpPill}
                                  accessibilityRole="button"
                                  accessibilityLabel="Kembali ke bulan ini"
                                >
                                  <Text style={styles.todayJumpPillText}>
                                    Bulan Ini
                                  </Text>
                                </SpringPressable>
                              )}
                            </View>

                            <SpringPressable
                              onPress={() =>
                                setSelectedMonth((m) => shiftMonthStr(m, 1))
                              }
                              disabled={isNextMonthDisabled}
                              style={[
                                styles.calendarNavBtn,
                                isNextMonthDisabled &&
                                  styles.calendarNavBtnDisabled,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel="Bulan berikutnya"
                            >
                              <Ionicons
                                name="chevron-forward"
                                size={18}
                                color={shadcn.foreground}
                              />
                            </SpringPressable>
                          </View>

                          {/* Filter Status Cepat */}
                          <View style={styles.filterChipsRow}>
                            {filterOptions.map((opt) => {
                              const isActive = statusFilter === opt.value;
                              return (
                                <SpringPressable
                                  key={opt.value}
                                  onPress={() =>
                                    handleSelectStatusFilter(opt.value)
                                  }
                                  style={[
                                    styles.filterChip,
                                    isActive && styles.filterChipActive,
                                  ]}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: isActive }}
                                  accessibilityLabel={`Filter status ${opt.label}`}
                                >
                                  <Text
                                    style={[
                                      styles.filterChipText,
                                      isActive && styles.filterChipTextActive,
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {opt.value === "ALL"
                                      ? opt.label
                                      : `${opt.label} (${opt.count})`}
                                  </Text>
                                </SpringPressable>
                              );
                            })}
                          </View>

                          {showEmptyFilterNotice && (
                            <Text style={styles.filterEmptyHint}>
                              Tidak ada catatan{" "}
                              {activeFilterOption?.label.toLowerCase()} pada{" "}
                              {selectedMonthLabel}.
                            </Text>
                          )}

                          {Boolean(monthError) && (
                            <View style={styles.monthErrorBox}>
                              <Text style={styles.monthErrorText}>
                                {monthError}
                              </Text>
                              <SpringPressable
                                onPress={() =>
                                  fetchMonthAttendance({
                                    preserveSelection: true,
                                  })
                                }
                                style={styles.monthRetryBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Muat ulang data bulan ini"
                              >
                                <Text style={styles.monthRetryText}>
                                  Muat Ulang
                                </Text>
                              </SpringPressable>
                            </View>
                          )}

                          {/* Grid 7 Kolom: Sen - Min */}
                          <View style={styles.calendarGrid}>
                            <View style={styles.calendarWeekRow}>
                              {KALENDER_HARI_SINGKAT.map((dayName, idx) => (
                                <View
                                  key={dayName}
                                  style={styles.calendarWeekdayCell}
                                >
                                  <Text
                                    style={[
                                      styles.calendarWeekdayText,
                                      idx >= 5 &&
                                        styles.calendarWeekdayWeekendText,
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {dayName}
                                  </Text>
                                </View>
                              ))}
                            </View>

                            {monthWeeks.map((week, wIdx) => (
                              <View
                                key={`${selectedMonth}-w-${wIdx}`}
                                style={styles.calendarWeekRow}
                              >
                                {week.map((cell, cIdx) => {
                                  if (!cell) {
                                    return (
                                      <View
                                        key={`empty-${wIdx}-${cIdx}`}
                                        style={styles.calendarDayPlaceholder}
                                      />
                                    );
                                  }

                                  const entry = dayMap.get(cell.dateStr);
                                  const isSelected =
                                    cell.dateStr === selectedDate;
                                  const isToday = cell.dateStr === todayWib;
                                  const cellVisual = getStatusVisual(
                                    entry?.status ?? null
                                  );
                                  const hasSessions =
                                    (entry?.sessions.length ?? 0) > 0;
                                  const isDimmed =
                                    statusFilter !== "ALL" &&
                                    entry?.status !== statusFilter;

                                  return (
                                    <SpringPressable
                                      key={cell.dateStr}
                                      onPress={() =>
                                        setSelectedDate(cell.dateStr)
                                      }
                                      style={[
                                        styles.calendarDayCell,
                                        entry && {
                                          backgroundColor: cellVisual.bg,
                                        },
                                        isSelected &&
                                          styles.calendarDayCellSelected,
                                        isToday &&
                                          !isSelected &&
                                          styles.calendarDayCellToday,
                                        isToday &&
                                          isSelected &&
                                          styles.calendarDayCellTodaySelected,
                                        isDimmed && styles.calendarDayCellDimmed,
                                      ]}
                                      accessibilityRole="button"
                                      accessibilityState={{
                                        selected: isSelected,
                                      }}
                                      accessibilityLabel={`${formatWibDate(
                                        cell.dateStr,
                                        { includeDay: true }
                                      )}, ${
                                        entry
                                          ? cellVisual.label
                                          : "Belum tercatat"
                                      }`}
                                    >
                                      <Text
                                        style={[
                                          styles.calendarDayNum,
                                          cell.isWeekend &&
                                            !entry &&
                                            styles.calendarDayNumWeekend,
                                          entry && { color: cellVisual.text },
                                          isSelected &&
                                            styles.calendarDayNumSelected,
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {cell.day}
                                      </Text>
                                      <View style={styles.calendarDotSlot}>
                                        {(hasSessions || (isSelected && Boolean(entry))) && (
                                          <View
                                            style={[
                                              styles.calendarSessionDot,
                                              {
                                                backgroundColor: isSelected
                                                  ? hasSessions
                                                    ? bento.creamBadge
                                                    : cellVisual.bg
                                                  : cellVisual.text,
                                              },
                                            ]}
                                          />
                                        )}
                                      </View>
                                    </SpringPressable>
                                  );
                                })}
                              </View>
                            ))}
                          </View>

                          {/* Legenda 1 Baris */}
                          <View style={styles.calendarLegendRow}>
                            {(
                              [
                                AttendanceStatus.HADIR,
                                AttendanceStatus.SAKIT,
                                AttendanceStatus.IZIN,
                                AttendanceStatus.ALPA,
                              ] as AttendanceStatus[]
                            ).map((st) => {
                              const vis = getStatusVisual(st);
                              return (
                                <View
                                  key={st}
                                  style={styles.calendarLegendItem}
                                >
                                  <View
                                    style={[
                                      styles.calendarLegendSwatch,
                                      {
                                        backgroundColor: vis.bg,
                                        borderColor: vis.text,
                                      },
                                    ]}
                                  />
                                  <Text style={styles.calendarLegendText}>
                                    {vis.label}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        </View>

                        {/* Panel Detail Harian Terpilih */}
                        <View style={styles.detailCard}>
                          <View style={styles.detailHeaderRow}>
                            <View style={styles.detailDateCol}>
                              <View style={styles.detailDateTitleRow}>
                                <Text style={styles.detailDateTitle}>
                                  {formatWibDate(selectedDate, {
                                    includeDay: true,
                                  })}
                                </Text>
                                {selectedIsToday && (
                                  <View style={styles.detailTodayBadge}>
                                    <Text style={styles.detailTodayBadgeText}>
                                      Hari Ini
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>

                            <View
                              style={[
                                styles.detailStatusPill,
                                { backgroundColor: selectedDayVisual.bg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.detailStatusPillText,
                                  { color: selectedDayVisual.text },
                                ]}
                              >
                                {selectedDayVisual.label}
                              </Text>
                            </View>
                          </View>

                          {selectedDayRecord ? (
                            <View style={styles.detailMetaStack}>
                              {(Boolean(
                                selectedDayRecord.dailyRecord?.check_in_time
                              ) ||
                                Boolean(
                                  selectedDayRecord.dailyRecord?.check_out_time
                                )) && (
                                <View style={styles.detailTimeRow}>
                                  {Boolean(
                                    selectedDayRecord.dailyRecord?.check_in_time
                                  ) && (
                                    <View style={styles.detailTimeChip}>
                                      <Ionicons
                                        name="log-in-outline"
                                        size={14}
                                        color={bento.pastelMutedText}
                                      />
                                      <Text style={styles.detailTimeChipText}>
                                        Masuk:{" "}
                                        {
                                          selectedDayRecord.dailyRecord
                                            ?.check_in_time
                                        }{" "}
                                        WIB
                                      </Text>
                                    </View>
                                  )}
                                  {Boolean(
                                    selectedDayRecord.dailyRecord
                                      ?.check_out_time
                                  ) && (
                                    <View style={styles.detailTimeChip}>
                                      <Ionicons
                                        name="log-out-outline"
                                        size={14}
                                        color={bento.pastelMutedText}
                                      />
                                      <Text style={styles.detailTimeChipText}>
                                        Pulang:{" "}
                                        {
                                          selectedDayRecord.dailyRecord
                                            ?.check_out_time
                                        }{" "}
                                        WIB
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              )}

                              {!selectedDayRecord.dailyRecord?.check_in_time &&
                                !selectedDayRecord.dailyRecord?.check_out_time &&
                                selectedDayRecord.sessions.length > 0 && (
                                  <View style={styles.detailInfoRow}>
                                    <Ionicons
                                      name="time-outline"
                                      size={14}
                                      color={bento.pastelMutedText}
                                    />
                                    <Text style={styles.detailInfoText}>
                                      Tercatat dari{" "}
                                      {selectedDayRecord.sessions.length} jam
                                      pelajaran
                                    </Text>
                                  </View>
                                )}

                              {!selectedDayRecord.dailyRecord?.check_in_time &&
                                !selectedDayRecord.dailyRecord?.check_out_time &&
                                selectedDayRecord.sessions.length === 0 &&
                                !selectedDayRecord.dailyRecord?.notes?.trim() && (
                                  <View style={styles.detailInfoRow}>
                                    <Ionicons
                                      name="information-circle-outline"
                                      size={14}
                                      color={bento.pastelMutedText}
                                    />
                                    <Text style={styles.detailInfoText}>
                                      Status harian tercatat tanpa catatan tambahan.
                                    </Text>
                                  </View>
                                )}

                              {Boolean(
                                selectedDayRecord.dailyRecord?.notes?.trim()
                              ) && (
                                <View style={styles.detailNoteBox}>
                                  <Text style={styles.detailNoteLabel}>
                                    Catatan Harian
                                  </Text>
                                  <Text style={styles.detailNoteText}>
                                    {selectedDayRecord.dailyRecord?.notes?.trim()}
                                  </Text>
                                </View>
                              )}
                            </View>
                          ) : (
                            <View style={styles.detailEmptyBox}>
                              <Ionicons
                                name={
                                  selectedIsWeekend
                                    ? "sunny-outline"
                                    : "calendar-clear-outline"
                                }
                                size={18}
                                color={bento.pastelMutedText}
                              />
                              <Text style={styles.detailEmptyText}>
                                {selectedIsWeekend
                                  ? "Hari libur akhir pekan"
                                  : "Belum ada catatan presensi pada tanggal ini"}
                              </Text>
                            </View>
                          )}

                          {/* Pengajuan Izin terkait tanggal terpilih */}
                          {selectedDayLeaves.length > 0 && (
                            <View style={styles.detailSubSection}>
                              <Text style={styles.detailSubSectionTitle}>
                                Pengajuan Izin Tanggal Ini
                              </Text>
                              {selectedDayLeaves.map((lr) => {
                                const isSakit =
                                  lr.leave_type === LeaveType.SAKIT;
                                const leaveBadge =
                                  lr.status === LeaveStatus.APPROVED
                                    ? {
                                        label: "Disetujui",
                                        bg: shadcn.status.success.bg,
                                        text: shadcn.status.success.text,
                                        border: shadcn.status.success.border,
                                      }
                                    : lr.status === LeaveStatus.REJECTED
                                    ? {
                                        label: "Ditolak",
                                        bg: shadcn.status.danger.bg,
                                        text: shadcn.status.danger.text,
                                        border: shadcn.status.danger.border,
                                      }
                                    : {
                                        label: "Menunggu",
                                        bg: shadcn.status.warning.bg,
                                        text: shadcn.status.warning.text,
                                        border: shadcn.status.warning.border,
                                      };
                                return (
                                  <View
                                    key={lr.id}
                                    style={[
                                      styles.detailLeaveCard,
                                      {
                                        backgroundColor: leaveBadge.bg,
                                        borderColor: leaveBadge.border,
                                      },
                                    ]}
                                  >
                                    <View style={styles.detailLeaveTopRow}>
                                      <Text
                                        style={[
                                          styles.detailLeaveType,
                                          { color: leaveBadge.text },
                                        ]}
                                      >
                                        {isSakit
                                          ? "Izin Sakit"
                                          : "Izin Keperluan"}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.detailLeaveStatus,
                                          { color: leaveBadge.text },
                                        ]}
                                      >
                                        {leaveBadge.label}
                                      </Text>
                                    </View>
                                    <Text style={styles.detailLeaveReason}>
                                      {lr.reason}
                                    </Text>
                                    {Boolean(lr.review_notes?.trim()) && (
                                      <Text style={styles.detailLeaveReview}>
                                        Catatan guru: {lr.review_notes}
                                      </Text>
                                    )}
                                  </View>
                                );
                              })}
                            </View>
                          )}

                          {/* Rincian Jam Pelajaran tanggal terpilih */}
                          {selectedDayRecord &&
                            selectedDayRecord.sessions.length > 0 && (
                              <View style={styles.detailSubSection}>
                                <Text style={styles.detailSubSectionTitle}>
                                  Rincian per Jam Pelajaran (
                                  {selectedDayRecord.sessions.length})
                                </Text>
                                <View style={styles.detailSessionsBox}>
                                  {selectedDayRecord.sessions.map((si, idx) => {
                                    const siVisual = getStatusVisual(si.status);
                                    return (
                                      <React.Fragment key={si.id}>
                                        {idx > 0 && <Separator />}
                                        <View style={styles.detailSessionRow}>
                                          <View
                                            style={styles.detailSessionTopRow}
                                          >
                                            <Text
                                              style={styles.detailSessionSubject}
                                            >
                                              {si.subject}
                                            </Text>
                                            <View
                                              style={[
                                                styles.detailSessionPill,
                                                { backgroundColor: siVisual.bg },
                                              ]}
                                            >
                                              <Text
                                                style={[
                                                  styles.detailSessionPillText,
                                                  { color: siVisual.text },
                                                ]}
                                              >
                                                {siVisual.label}
                                              </Text>
                                            </View>
                                          </View>
                                          <Text style={styles.detailSessionMeta}>
                                            {si.start_time} - {si.end_time} WIB ·{" "}
                                            {si.teacher_name}
                                          </Text>
                                          {Boolean(si.notes?.trim()) && (
                                            <Text
                                              style={styles.detailSessionNotes}
                                            >
                                              {si.notes?.trim()}
                                            </Text>
                                          )}
                                        </View>
                                      </React.Fragment>
                                    );
                                  })}
                                </View>
                              </View>
                            )}

                          {/* Aksi Cepat Ajukan Izin */}
                          {canQuickRequestLeave && (
                            <Button
                              title="Ajukan Izin untuk Tanggal Ini"
                              onPress={() => handleOpenModal(selectedDate)}
                              variant="default"
                              size="md"
                              leftIcon={
                                <Ionicons
                                  name="document-text-outline"
                                  size={16}
                                  color={bento.obsidianForeground}
                                />
                              }
                              style={styles.detailQuickActionBtn}
                              accessibilityLabel={`Ajukan izin untuk tanggal ${formatWibDate(
                                selectedDate
                              )}`}
                            />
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

                        <View style={leaveRequests.length === 0 ? styles.listCard : styles.leaveList}>
                          {leaveRequests.length === 0 ? (
                            <View style={styles.emptyInlineRow}>
                              <Text style={styles.emptyInlineText}>
                                Belum ada riwayat permohonan izin atau sakit
                                yang diajukan.
                              </Text>
                            </View>
                          ) : (
                            leaveRequests.map((item) => {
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
                                <View key={item.id} style={styles.leaveItemCard}>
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
                                  <StepTrack
                                    steps={[
                                      { label: "Diajukan" },
                                      { label: "Ditinjau" },
                                      {
                                        label:
                                          item.status === "REJECTED"
                                            ? "Ditolak"
                                            : "Disetujui",
                                      },
                                    ]}
                                    currentStep={
                                      item.status === "APPROVED" ||
                                      item.status === "REJECTED"
                                        ? 2
                                        : 1
                                    }
                                    tone={statusTone}
                                  />
                                  {Boolean(item.attachment_url) && (
                                    <Button
                                      title="Lihat Lampiran Surat"
                                      variant="outline"
                                      size="sm"
                                      onPress={() =>
                                        setPreviewAttachmentUrl(item.attachment_url!)
                                      }
                                      leftIcon={
                                        <Ionicons
                                          name="document-attach-outline"
                                          size={15}
                                          color={shadcn.foreground}
                                        />
                                      }
                                      accessibilityLabel="Lihat lampiran surat izin"
                                    />
                                  )}
                                </View>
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

          <AttachmentPickerField
            label="Foto / PDF Surat Dokter atau Keterangan (Opsional)"
            kind="LEAVE"
            studentId={activeStudent?.id}
            value={attachmentUrl}
            onChange={setAttachmentUrl}
            onPreviewPress={(url) => setPreviewAttachmentUrl(url)}
            urlPlaceholder="https://surat-dokter.demo/foto.jpg"
            helperText="Opsional. Unggah foto JPG/PNG/WebP atau PDF maks 5 MB jika sakit lebih dari 2 hari."
          />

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

      <AttachmentViewerModal
        url={previewAttachmentUrl}
        title="Lampiran Surat Izin"
        onClose={() => setPreviewAttachmentUrl(null)}
      />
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
    fontSize: 12,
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
    fontSize: 12,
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
    fontVariant: ["tabular-nums"],
  },
  metricValue: {
    fontSize: typography.size.xl,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  metricSub: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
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
    fontVariant: ["tabular-nums"],
  },
  todayStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
  },
  todayStatusPillText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  todayStatusDetail: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  leaveList: {
    width: "100%",
    gap: spacing.lg,
  },
  leaveItemCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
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
  calendarCard: {
    width: "100%",
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: "hidden",
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  calendarNavBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarNavBtnDisabled: {
    opacity: 0.35,
  },
  calendarTitleGroup: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 4,
  },
  calendarTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  calendarTitle: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  todayJumpPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: bento.creamBadge,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  todayJumpPillText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.obsidian,
  },
  filterChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  filterChip: {
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    alignItems: "center",
    justifyContent: "center",
  },
  filterChipActive: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  filterChipText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.pastelMutedText,
  },
  filterChipTextActive: {
    color: bento.obsidianForeground,
  },
  filterEmptyHint: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  monthErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    backgroundColor: shadcn.status.danger.bg,
    borderWidth: 1,
    borderColor: shadcn.status.danger.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  monthErrorText: {
    flex: 1,
    minWidth: 0,
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.status.danger.text,
  },
  monthRetryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    borderWidth: 1,
    borderColor: shadcn.status.danger.border,
  },
  monthRetryText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    color: shadcn.status.danger.text,
  },
  calendarGrid: {
    marginHorizontal: -spacing.md,
    gap: 4,
  },
  calendarWeekRow: {
    flexDirection: "row",
    gap: 0,
  },
  calendarWeekdayCell: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    paddingVertical: 4,
  },
  calendarWeekdayText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.pastelMutedText,
  },
  calendarWeekdayWeekendText: {
    color: shadcn.mutedForeground,
  },
  calendarDayPlaceholder: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minHeight,
  },
  calendarDayCell: {
    flex: 1,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    gap: 2,
  },
  calendarDayCellSelected: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  calendarDayCellToday: {
    borderWidth: 1.5,
    borderColor: bento.obsidian,
  },
  calendarDayCellTodaySelected: {
    borderWidth: 1.5,
    borderColor: bento.obsidianActiveBorder,
  },
  calendarDayCellDimmed: {
    opacity: 0.28,
  },
  calendarDayNum: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  calendarDayNumWeekend: {
    color: shadcn.mutedForeground,
  },
  calendarDayNumSelected: {
    color: bento.obsidianForeground,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
  },
  calendarDotSlot: {
    height: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarSessionDot: {
    width: 4,
    height: 4,
    borderRadius: radius.full,
  },
  calendarLegendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
  },
  calendarLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  calendarLegendSwatch: {
    width: 10,
    height: 10,
    borderRadius: shapes.micro,
    borderWidth: 1,
  },
  calendarLegendText: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  detailCard: {
    width: "100%",
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: "hidden",
  },
  detailHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  detailDateCol: {
    flex: 1,
    minWidth: 0,
  },
  detailDateTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  detailDateTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  detailTodayBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: bento.creamBadge,
  },
  detailTodayBadgeText: {
    fontSize: 10,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  detailStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  detailStatusPillText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
  },
  detailMetaStack: {
    gap: spacing.sm,
  },
  detailTimeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  detailTimeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
  },
  detailTimeChipText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  detailInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  detailInfoText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  detailNoteBox: {
    backgroundColor: bento.warmCanvas,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 3,
  },
  detailNoteLabel: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.pastelMutedText,
  },
  detailNoteText: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
  },
  detailEmptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: bento.warmCanvas,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  detailEmptyText: {
    flex: 1,
    minWidth: 0,
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  detailSubSection: {
    gap: spacing.xs,
  },
  detailSubSectionTitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  detailLeaveCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  detailLeaveTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  detailLeaveType: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
  },
  detailLeaveStatus: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
  },
  detailLeaveReason: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
  },
  detailLeaveReview: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  detailSessionsBox: {
    borderWidth: 1,
    borderColor: shadcn.border,
    borderRadius: radius.lg,
    backgroundColor: bento.warmCanvas,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  detailSessionRow: {
    paddingVertical: spacing.sm,
    gap: 3,
  },
  detailSessionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  detailSessionSubject: {
    flex: 1,
    minWidth: 0,
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  detailSessionPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  detailSessionPillText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
  },
  detailSessionMeta: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  detailSessionNotes: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
    marginTop: 2,
  },
  detailQuickActionBtn: {
    width: "100%",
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
    fontSize: 12,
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
