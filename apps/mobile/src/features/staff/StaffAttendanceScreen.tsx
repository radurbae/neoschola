import React, { useState, useCallback, useMemo, useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Switch,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  AttendanceStatus,
  DayOfWeek,
  LeaveType,
  Role,
  formatTanggalId,
  type Schedule,
  type SessionAttendanceWindow,
} from "@neoschola/shared";
import { useFocusEffect, useRouter } from "expo-router";
import {
  TopUtilityBar,
  PastelStatCard,
  Card,
  Badge,
  Button,
  HoldToConfirmButton,
  Input,
  StateView,
  Avatar,
  Alert,
  Sheet,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  MOTION,
  useReducedMotion,
  type BadgeVariant,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import type { ClassAttendanceItem } from "../../lib/api";
import {
  downloadBinaryFile,
  formatYearMonthId,
  shiftYearMonth,
} from "../../lib/excelFile";
import {
  bento,
  breakpoints,
  layout,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../../theme/tokens";

interface ClassOption {
  id: string;
  name: string;
}

const ABSENCE_PRIORITY: Record<AttendanceStatus, number> = {
  [AttendanceStatus.ALPA]: 0,
  [AttendanceStatus.SAKIT]: 1,
  [AttendanceStatus.IZIN]: 2,
  [AttendanceStatus.HADIR]: 3,
};

function getStatusBadgeMeta(status: AttendanceStatus): {
  label: string;
  bg: string;
  text: string;
  badgeVariant: BadgeVariant;
} {
  switch (status) {
    case AttendanceStatus.HADIR:
      return {
        label: "Hadir",
        bg: bento.mint,
        text: bento.mintText,
        badgeVariant: "success",
      };
    case AttendanceStatus.SAKIT:
      return {
        label: "Sakit",
        bg: bento.butter,
        text: bento.butterText,
        badgeVariant: "warning",
      };
    case AttendanceStatus.IZIN:
      return {
        label: "Izin",
        bg: bento.iceBlue,
        text: bento.iceBlueText,
        badgeVariant: "info",
      };
    case AttendanceStatus.ALPA:
      return {
        label: "Alpa",
        bg: shadcn.status.danger.bg,
        text: shadcn.status.danger.text,
        badgeVariant: "destructive",
      };
  }
}

const DAY_ORDER: Array<DayOfWeek | "MINGGU"> = [
  "MINGGU",
  DayOfWeek.SENIN,
  DayOfWeek.SELASA,
  DayOfWeek.RABU,
  DayOfWeek.KAMIS,
  DayOfWeek.JUMAT,
  DayOfWeek.SABTU,
];

const DAY_LABELS: Record<string, string> = {
  SENIN: "Senin",
  SELASA: "Selasa",
  RABU: "Rabu",
  KAMIS: "Kamis",
  JUMAT: "Jumat",
  SABTU: "Sabtu",
  MINGGU: "Minggu",
};

function getWibParts(nowMs: number): {
  dateWib: string;
  dayWib: DayOfWeek | "MINGGU";
  timeWib: string;
  minutes: number;
} {
  const wib = new Date(nowMs + 7 * 3600000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  const hh = wib.getUTCHours();
  const mm = wib.getUTCMinutes();
  return {
    dateWib: `${y}-${m}-${d}`,
    dayWib: DAY_ORDER[wib.getUTCDay()] || DayOfWeek.SENIN,
    timeWib: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
    minutes: hh * 60 + mm,
  };
}

function parseTimeToMinutes(timeStr: string): number {
  const [hhStr, mmStr] = timeStr.split(":");
  return Number(hhStr) * 60 + Number(mmStr);
}

function getClientSessionWindow(
  schedule: Schedule,
  targetDate: string,
  nowMs: number
): SessionAttendanceWindow {
  const { dateWib, dayWib, timeWib, minutes } = getWibParts(nowMs);
  const startMinutes = parseTimeToMinutes(schedule.start_time);
  const endMinutes = parseTimeToMinutes(schedule.end_time);
  const dayLabel = DAY_LABELS[schedule.day_of_week] || schedule.day_of_week;

  const base = {
    day_of_week: schedule.day_of_week,
    current_day_of_week: dayWib,
    start_time: schedule.start_time,
    end_time: schedule.end_time,
    current_time_wib: timeWib,
    current_date_wib: dateWib,
  };

  if (targetDate !== dateWib || schedule.day_of_week !== dayWib) {
    return {
      ...base,
      status: "WRONG_DAY",
      can_submit: false,
      reason: `Presensi ${schedule.subject} hanya terbuka pada hari ${dayLabel} pukul ${schedule.start_time} - ${schedule.end_time} WIB.`,
    };
  }

  if (minutes < startMinutes) {
    return {
      ...base,
      status: "NOT_STARTED",
      can_submit: false,
      reason: `Jam pelajaran ${schedule.subject} belum dimulai. Presensi dibuka pukul ${schedule.start_time} - ${schedule.end_time} WIB.`,
    };
  }

  if (minutes >= endMinutes) {
    return {
      ...base,
      status: "CLOSED",
      can_submit: false,
      reason: `Jam pelajaran ${schedule.subject} telah selesai (${schedule.end_time} WIB). Pengisian presensi sudah ditutup.`,
    };
  }

  return {
    ...base,
    status: "OPEN",
    can_submit: true,
    reason: `Pengisian presensi sedang dibuka hingga pukul ${schedule.end_time} WIB.`,
  };
}

function getChipWindowMeta(
  status: SessionAttendanceWindow["status"],
  isSelected: boolean
): { label: string; bg: string; text: string } {
  if (status === "OPEN") {
    return {
      label: "Dibuka",
      bg: isSelected ? bento.mint : shadcn.status.success.bg,
      text: isSelected ? bento.mintText : shadcn.status.success.text,
    };
  }
  if (status === "NOT_STARTED") {
    return {
      label: "Belum Mulai",
      bg: isSelected ? bento.butter : shadcn.status.warning.bg,
      text: isSelected ? bento.butterText : shadcn.status.warning.text,
    };
  }
  return {
    label: "Ditutup",
    bg: isSelected ? bento.obsidianHover : shadcn.status.neutral.bg,
    text: isSelected ? bento.obsidianMuted : shadcn.status.neutral.text,
  };
}

export function StaffAttendanceScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;

  const { user, classes } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [schedulesLoaded, setSchedulesLoaded] = useState<boolean>(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [showAllSchedules, setShowAllSchedules] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [apiSessionWindow, setApiSessionWindow] =
    useState<SessionAttendanceWindow | null>(null);
  const [exportSheetOpen, setExportSheetOpen] = useState<boolean>(false);
  const [exportMonth, setExportMonth] = useState<string>(() =>
    getWibParts(Date.now()).dateWib.slice(0, 7)
  );
  const [exportSelectedClassOnly, setExportSelectedClassOnly] =
    useState<boolean>(true);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  const availableClasses: ClassOption[] = useMemo(() => {
    if (isAdmin) {
      return classes && classes.length > 0
        ? classes.map((c) => ({ id: c.id, name: c.name }))
        : [
            { id: "cls_4a", name: "Kelas 4A" },
            { id: "cls_2b", name: "Kelas 2B" },
          ];
    }

    const seen = new Map<string, ClassOption>();
    for (const sch of schedules) {
      if (!seen.has(sch.class_id)) {
        const className =
          sch.class_name ||
          classes?.find((c) => c.id === sch.class_id)?.name ||
          sch.class_id;
        seen.set(sch.class_id, { id: sch.class_id, name: className });
      }
    }
    return Array.from(seen.values());
  }, [isAdmin, classes, schedules]);

  const [selectedClassId, setSelectedClassId] = useState<string>(
    isAdmin ? availableClasses[0]?.id || "cls_4a" : ""
  );

  useEffect(() => {
    if (availableClasses.length === 0) {
      if (!isAdmin && selectedClassId !== "") {
        setSelectedClassId("");
        setSelectedScheduleId(null);
      }
      return;
    }
    if (!availableClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(availableClasses[0].id);
      setSelectedScheduleId(null);
      setShowAllSchedules(false);
    }
  }, [availableClasses, selectedClassId, isAdmin]);

  const wibNow = useMemo(() => getWibParts(nowTick), [nowTick]);
  const todayStr = wibNow.dateWib;
  const todayDay = wibNow.dayWib;
  const selectedDate = todayStr;

  const classSchedules = useMemo(
    () => schedules.filter((s) => s.class_id === selectedClassId),
    [schedules, selectedClassId]
  );

  const todaySchedules = useMemo(
    () => classSchedules.filter((s) => s.day_of_week === todayDay),
    [classSchedules, todayDay]
  );

  const hasTodaySchedules = todaySchedules.length > 0;

  const displayedSchedules = useMemo(() => {
    if (!hasTodaySchedules || showAllSchedules) {
      return classSchedules;
    }
    return todaySchedules;
  }, [classSchedules, todaySchedules, hasTodaySchedules, showAllSchedules]);

  const effectiveScheduleId = useMemo(() => {
    if (classSchedules.length === 0) return null;
    if (
      selectedScheduleId &&
      classSchedules.some((s) => s.id === selectedScheduleId)
    ) {
      return selectedScheduleId;
    }

    const openToday = todaySchedules.find(
      (s) => getClientSessionWindow(s, selectedDate, nowTick).status === "OPEN"
    );
    if (openToday) return openToday.id;

    const upcomingToday = [...todaySchedules]
      .filter(
        (s) =>
          getClientSessionWindow(s, selectedDate, nowTick).status === "NOT_STARTED"
      )
      .sort(
        (a, b) =>
          parseTimeToMinutes(a.start_time) - parseTimeToMinutes(b.start_time)
      )[0];
    if (upcomingToday) return upcomingToday.id;

    return (todaySchedules[0] || classSchedules[0])?.id ?? null;
  }, [classSchedules, todaySchedules, selectedScheduleId, selectedDate, nowTick]);

  const selectedSchedule = useMemo(
    () => classSchedules.find((s) => s.id === effectiveScheduleId) || null,
    [classSchedules, effectiveScheduleId]
  );

  const activeWindow: SessionAttendanceWindow | null = useMemo(() => {
    if (!selectedSchedule) return apiSessionWindow;
    const clientWindow = getClientSessionWindow(
      selectedSchedule,
      selectedDate,
      nowTick
    );
    if (
      apiSessionWindow &&
      apiSessionWindow.current_date_wib === clientWindow.current_date_wib &&
      apiSessionWindow.start_time === clientWindow.start_time &&
      apiSessionWindow.end_time === clientWindow.end_time &&
      apiSessionWindow.status === clientWindow.status
    ) {
      return apiSessionWindow;
    }
    return clientWindow;
  }, [selectedSchedule, selectedDate, nowTick, apiSessionWindow]);

  const canSubmit =
    !isAdmin && Boolean(selectedSchedule) && Boolean(activeWindow?.can_submit);

  const [items, setItems] = useState<ClassAttendanceItem[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, { status: AttendanceStatus; notes: string }>
  >({});
  const [expandedNotesIds, setExpandedNotesIds] = useState<
    Record<string, boolean>
  >({});

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [isConfirmSheetOpen, setIsConfirmSheetOpen] = useState<boolean>(false);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [notifyGuardians, setNotifyGuardians] = useState<boolean>(true);
  const [modalError, setModalError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<boolean>(false);
  const justSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveScaleAnim = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current) {
        clearTimeout(justSavedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!justSaved || reducedMotion) {
      saveScaleAnim.setValue(1);
      return;
    }
    saveScaleAnim.setValue(0.96);
    const anim = Animated.spring(saveScaleAnim, {
      toValue: 1,
      ...MOTION.springGlide,
      useNativeDriver: Platform.OS !== "web",
    });
    anim.start();
    return () => anim.stop();
  }, [justSaved, reducedMotion, saveScaleAnim]);

  const scheduleFetchClassId = isAdmin ? selectedClassId : null;

  const fetchSchedules = useCallback(async () => {
    setScheduleError(null);
    try {
      const res = scheduleFetchClassId
        ? await api.getSchedule({ class_id: scheduleFetchClassId })
        : await api.getSchedule({ mine: true });
      setSchedules(res.schedules || []);
    } catch (err: any) {
      setSchedules([]);
      setScheduleError(
        err?.message || "Gagal memuat jadwal mengajar. Silakan coba kembali."
      );
    } finally {
      setSchedulesLoaded(true);
    }
  }, [scheduleFetchClassId]);

  const fetchAttendance = useCallback(
    async (isRefresh = false, preserveBanner = false) => {
      if (!selectedClassId) {
        setItems([]);
        setApiSessionWindow(null);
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
      if (!preserveBanner) {
        setSuccessBanner(null);
      }

      try {
        const res = await api.getClassAttendance({
          class_id: selectedClassId,
          date: selectedDate,
          schedule_id: effectiveScheduleId || undefined,
        });
        const fetchedItems = res.items || [];
        setItems(fetchedItems);
        setApiSessionWindow(res.session_window ?? null);

        const initialMap: Record<string, { status: AttendanceStatus; notes: string }> = {};
        const autoExpandedIds: Record<string, boolean> = {};
        for (const it of fetchedItems) {
          const status =
            it.status ||
            (it.approved_leave_type as AttendanceStatus | null) ||
            AttendanceStatus.HADIR;
          const notes =
            status === AttendanceStatus.HADIR
              ? it.notes || ""
              : it.notes || it.approved_leave_reason || "";
          initialMap[it.student_id] = {
            status,
            notes,
          };
          if (
            Boolean(it.approved_leave_id) &&
            status !== AttendanceStatus.HADIR &&
            notes.trim().length > 0
          ) {
            autoExpandedIds[it.student_id] = true;
          }
        }
        setAttendanceMap(initialMap);
        setExpandedNotesIds((prev) =>
          isRefresh ? { ...prev, ...autoExpandedIds } : autoExpandedIds
        );
      } catch (err: any) {
        setErrorMessage(
          err?.message || "Gagal memuat daftar presensi kelas. Silakan coba kembali."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedClassId, selectedDate, effectiveScheduleId]
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      setExpandedNotesIds({});
      setSchedulesLoaded(false);
      fetchSchedules();
    }, [user, fetchSchedules])
  );

  useEffect(() => {
    if (!user || !schedulesLoaded) return;
    fetchAttendance();
  }, [user, schedulesLoaded, fetchAttendance]);

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    if (!canSubmit) return;
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: {
        status,
        notes: prev[studentId]?.notes || "",
      },
    }));
  };

  const handleNotesChange = (studentId: string, notes: string) => {
    if (!canSubmit) return;
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || AttendanceStatus.HADIR,
        notes,
      },
    }));
  };

  const toggleNotesForStudent = (studentId: string) => {
    setExpandedNotesIds((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  const isDesktopThreeCol = width >= 1080;

  const absentDraftItems = useMemo(() => {
    return items
      .map((it) => ({
        student_id: it.student_id,
        student_name: it.student_name,
        status: attendanceMap[it.student_id]?.status || AttendanceStatus.HADIR,
        notes: (attendanceMap[it.student_id]?.notes || "").trim(),
      }))
      .filter((entry) => entry.status !== AttendanceStatus.HADIR)
      .sort((a, b) => ABSENCE_PRIORITY[a.status] - ABSENCE_PRIORITY[b.status]);
  }, [items, attendanceMap]);

  const handleMarkAllHadir = () => {
    if (!canSubmit) return;
    setAttendanceMap((prev) => {
      const next: Record<string, { status: AttendanceStatus; notes: string }> = {};
      for (const it of items) {
        if (it.approved_leave_id) {
          next[it.student_id] = prev[it.student_id] || {
            status:
              it.status ||
              (it.approved_leave_type as AttendanceStatus | null) ||
              AttendanceStatus.HADIR,
            notes: it.notes || it.approved_leave_reason || "",
          };
          continue;
        }
        next[it.student_id] = {
          status: AttendanceStatus.HADIR,
          notes: prev[it.student_id]?.notes || "",
        };
      }
      return next;
    });
  };

  const closeSheet = useCallback(() => {
    if (saving) return;
    setIsConfirmSheetOpen(false);
    setModalError(null);
  }, [saving]);

  const submitBulkAttendance = async (sendNotification: boolean) => {
    if (items.length === 0 || !canSubmit) return;

    if (justSavedTimerRef.current) {
      clearTimeout(justSavedTimerRef.current);
      justSavedTimerRef.current = null;
    }
    setJustSaved(false);
    setSaving(true);
    setSuccessBanner(null);
    setErrorMessage(null);
    setModalError(null);

    const attendancesPayload = items.map((it) => ({
      student_id: it.student_id,
      status: attendanceMap[it.student_id]?.status || AttendanceStatus.HADIR,
      notes: attendanceMap[it.student_id]?.notes || "",
    }));

    try {
      const res = await api.bulkAttendance({
        class_id: selectedClassId,
        date: selectedDate,
        schedule_id: effectiveScheduleId || undefined,
        attendances: attendancesPayload,
        notify_guardians: sendNotification,
      });

      const sessionLabel = selectedSchedule
        ? ` (${selectedSchedule.subject}, ${selectedSchedule.start_time} - ${selectedSchedule.end_time} WIB)`
        : "";

      const absentCount = absentDraftItems.length;
      let message = `Presensi${sessionLabel} berhasil disimpan (${res.recorded_count} siswa hadir).`;

      if (absentCount > 0) {
        if (res.notified_count > 0) {
          message = `Presensi${sessionLabel} ${res.recorded_count} siswa tersimpan · Notifikasi sistem terkirim ke ${res.notified_count} wali murid.`;
        } else if (sendNotification && res.notified_count === 0) {
          message = `Presensi${sessionLabel} ${res.recorded_count} siswa tersimpan · Tidak ada akun wali tertaut untuk menerima notifikasi.`;
        } else if (!sendNotification) {
          message = `Presensi${sessionLabel} ${res.recorded_count} siswa tersimpan tanpa mengirim notifikasi.`;
        }
      }

      await fetchAttendance(true, true);
      setSuccessBanner(message);
      setIsConfirmSheetOpen(false);
      if (justSavedTimerRef.current) {
        clearTimeout(justSavedTimerRef.current);
      }
      setJustSaved(true);
      justSavedTimerRef.current = setTimeout(() => {
        setJustSaved(false);
        justSavedTimerRef.current = null;
      }, 2200);
    } catch (err: any) {
      const errorMsg =
        err?.message || "Gagal menyimpan presensi kelas. Mohon coba beberapa saat lagi.";
      if (isConfirmSheetOpen) {
        setModalError(errorMsg);
      } else {
        setErrorMessage(errorMsg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAttendance = async () => {
    if (items.length === 0 || !canSubmit) return;

    if (absentDraftItems.length === 0) {
      await submitBulkAttendance(true);
      return;
    }

    setNotifyGuardians(true);
    setModalError(null);
    setIsConfirmSheetOpen(true);
  };

  const homeroomClassIds = useMemo(
    () => new Set((classes || []).map((c) => c.id)),
    [classes]
  );
  const selectedClassOption = availableClasses.find(
    (c) => c.id === selectedClassId
  );
  const canExportSelectedClass = Boolean(
    selectedClassId && (isAdmin || homeroomClassIds.has(selectedClassId))
  );

  const handleOpenExportSheet = () => {
    setExportMonth(selectedDate.slice(0, 7));
    setExportSelectedClassOnly(canExportSelectedClass);
    setExportError(null);
    setExportSuccess(null);
    setExportSheetOpen(true);
  };

  const handleDownloadAttendanceExport = async () => {
    setExportError(null);
    setExportSuccess(null);
    setExportingExcel(true);
    try {
      const targetClassId =
        canExportSelectedClass && exportSelectedClassOnly
          ? selectedClassId
          : undefined;
      const { bytes, filename } = await api.downloadAttendanceExportXlsx({
        month: exportMonth,
        class_id: targetClassId,
      });
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setExportError(
          downloadRes.message || "Unduh file Excel saat ini tersedia di versi Web."
        );
        return;
      }
      setExportSuccess(`File ${filename} berhasil diunduh.`);
    } catch (err: any) {
      setExportError(
        err?.message || "Gagal mengunduh rekap presensi. Silakan coba kembali."
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const summaryCounts = items.reduce(
    (acc, it) => {
      const st = attendanceMap[it.student_id]?.status || AttendanceStatus.HADIR;
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    {
      [AttendanceStatus.HADIR]: 0,
      [AttendanceStatus.SAKIT]: 0,
      [AttendanceStatus.IZIN]: 0,
      [AttendanceStatus.ALPA]: 0,
    } as Record<AttendanceStatus, number>
  );

  return (
    <View style={[styles.container, isTablet && styles.containerDesktop]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: isTablet ? 8 : 4,
            gap: isTablet ? layout.bentoGap : layout.sectionGap,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
          },
          isTablet && styles.scrollContentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAttendance(true)}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        <TopUtilityBar
          noHorizontalPadding
          title="Presensi Pelajaran"
          subtitle={
            isAdmin
              ? "Rekap kehadiran peserta didik per jam pelajaran (hanya baca)"
              : "Diisi guru pengampu sesuai jam pelajaran berlangsung"
          }
        />
        <StaggerItem index={0}>
          <View style={isTablet ? styles.statsRowTablet : styles.statsRowMobile}>
            <PastelStatCard
              tone="mint"
              compact={!isTablet}
              value={String(summaryCounts[AttendanceStatus.HADIR])}
              label="Hadir"
              icon="checkmark-circle-outline"
              trendText="Tepat waktu"
              style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
            />
            <PastelStatCard
              tone="butter"
              compact={!isTablet}
              value={String(summaryCounts[AttendanceStatus.SAKIT])}
              label="Sakit"
              icon="medkit-outline"
              trendText="Perlu istirahat"
              style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
            />
            <PastelStatCard
              tone="iceBlue"
              compact={!isTablet}
              value={String(
                summaryCounts[AttendanceStatus.IZIN] +
                  summaryCounts[AttendanceStatus.ALPA]
              )}
              label="Izin & Alpa"
              icon="alert-circle-outline"
              trendText={`${summaryCounts[AttendanceStatus.IZIN]} Izin / ${summaryCounts[AttendanceStatus.ALPA]} Alpa`}
              style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
            />
          </View>
        </StaggerItem>

        <StaggerItem index={1}>
          <Card style={styles.controlCard}>
            {availableClasses.length > 0 ? (
              <>
                <Text style={styles.controlLabel}>Pilih Rombel / Kelas:</Text>
                <ScrollView
                  horizontal
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Pilih rombel atau kelas"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.classChipsRow}
                >
                  {availableClasses.map((cls) => {
                    const isSelected = cls.id === selectedClassId;
                    return (
                      <SpringPressable
                        key={cls.id}
                        style={[
                          styles.classChip,
                          isSelected ? styles.classChipSelected : styles.classChipUnselected,
                        ]}
                        onPress={() => {
                          if (cls.id !== selectedClassId) {
                            setSelectedScheduleId(null);
                            setShowAllSchedules(false);
                            setApiSessionWindow(null);
                            if (isAdmin) {
                              setSchedulesLoaded(false);
                            }
                            setSelectedClassId(cls.id);
                          }
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                        accessibilityLabel={`Pilih rombel ${cls.name}`}
                      >
                        <Text
                          style={[
                            styles.classChipText,
                            isSelected ? styles.classChipTextSelected : styles.classChipTextUnselected,
                          ]}
                        >
                          {cls.name}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : scheduleError ? (
              <Alert
                variant="destructive"
                title="Gagal Memuat Jadwal"
                description={scheduleError}
                style={styles.alertBanner}
              />
            ) : schedulesLoaded && !isAdmin ? (
              <StateView
                type="empty"
                title="Belum Ada Jadwal Mengajar"
                message="Presensi hanya dapat diisi oleh guru pengampu mata pelajaran sesuai jadwal yang terdaftar pada akun Anda."
              />
            ) : null}

            {Boolean(scheduleError) && availableClasses.length > 0 && (
              <Alert
                variant="destructive"
                title="Gagal Memuat Jadwal"
                description={scheduleError!}
                style={styles.alertBanner}
              />
            )}

            {classSchedules.length > 0 && (
              <View style={styles.schedulePickerBlock}>
                <View style={styles.scheduleHeaderRow}>
                  <Text style={styles.controlLabel}>Pilih Jam Pelajaran:</Text>
                  {hasTodaySchedules ? (
                    <SpringPressable
                      onPress={() => setShowAllSchedules((prev) => !prev)}
                      style={[
                        styles.scheduleFilterBtn,
                        showAllSchedules && styles.scheduleFilterBtnActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showAllSchedules
                          ? "Tampilkan jadwal hari ini saja"
                          : "Tampilkan semua jadwal pelajaran"
                      }
                    >
                      <Text
                        style={[
                          styles.scheduleFilterText,
                          showAllSchedules && styles.scheduleFilterTextActive,
                        ]}
                      >
                        {showAllSchedules ? "Hari Ini Saja" : "Semua Jadwal"}
                      </Text>
                    </SpringPressable>
                  ) : (
                    <Badge label="Semua Jadwal" variant="outline" />
                  )}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.scheduleChipsRow}
                >
                  {displayedSchedules.map((sch) => {
                    const isSelected = sch.id === effectiveScheduleId;
                    const dayLabel = DAY_LABELS[sch.day_of_week] || sch.day_of_week;
                    const chipWindow = getClientSessionWindow(sch, selectedDate, nowTick);
                    const chipStatus = getChipWindowMeta(chipWindow.status, isSelected);
                    return (
                      <SpringPressable
                        key={sch.id}
                        style={[
                          styles.scheduleCardChip,
                          isSelected
                            ? styles.scheduleCardChipSelected
                            : styles.scheduleCardChipUnselected,
                        ]}
                        onPress={() => setSelectedScheduleId(sch.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`Pilih jam pelajaran ${sch.subject}, ${dayLabel} ${sch.start_time} sampai ${sch.end_time}, pengampu ${sch.teacher_name}, status ${chipStatus.label}`}
                      >
                        <View style={styles.scheduleChipTopRow}>
                          <Text
                            style={[
                              styles.scheduleChipSubject,
                              isSelected && styles.scheduleChipTextSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {sch.subject}
                          </Text>
                          <View
                            style={[
                              styles.scheduleChipStatusPill,
                              { backgroundColor: chipStatus.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.scheduleChipStatusText,
                                { color: chipStatus.text },
                              ]}
                            >
                              {chipStatus.label}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.scheduleChipMeta,
                            isSelected && styles.scheduleChipMetaSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {dayLabel} · {sch.start_time} - {sch.end_time} WIB
                        </Text>
                        <Text
                          style={[
                            styles.scheduleChipTeacher,
                            isSelected && styles.scheduleChipMetaSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {sch.teacher_name}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {Boolean(selectedClassId) && (
              <View style={styles.dateLockCard}>
                <View style={styles.dateLockLeft}>
                  <View style={styles.dateIconWrapper}>
                    <Ionicons name="calendar" size={18} color={shadcn.primary} />
                  </View>
                  <View style={styles.dateTextCol}>
                    <View style={styles.dateHeaderRow}>
                      <Text style={styles.datePrimaryText}>
                        {formatTanggalId(selectedDate, { includeDay: true })}
                      </Text>
                      <Badge label="Hari Ini" variant="secondary" />
                    </View>
                    <Text style={styles.dateSubtext} numberOfLines={2}>
                      {selectedSchedule
                        ? `${selectedSchedule.subject} (${selectedSchedule.start_time} - ${selectedSchedule.end_time} WIB) · direkap di akun TU`
                        : "Tanggal otomatis · direkap di akun TU"}
                    </Text>
                  </View>
                </View>

                <View style={styles.dateActionsRow}>
                  <Button
                    title="Ekspor Excel"
                    variant="outline"
                    size="sm"
                    onPress={handleOpenExportSheet}
                    accessibilityLabel="Ekspor rekap presensi bulanan ke Excel"
                    leftIcon={
                      <Ionicons
                        name="download-outline"
                        size={16}
                        color={shadcn.foreground}
                      />
                    }
                  />
                  {items.length > 0 && !loading && (
                    <HoldToConfirmButton
                      label="Semua Hadir"
                      holdingLabel="Tahan 0,8 dtk..."
                      confirmedLabel="Semua Ditandai Hadir"
                      variant="primary"
                      holdDurationMs={800}
                      disabled={!canSubmit}
                      onConfirm={handleMarkAllHadir}
                      onAccessibleActivate={() => setConfirmAllOpen(true)}
                    />
                  )}
                  {items.length > 0 && !loading && (
                    <Button title="Konfirmasi semua hadir" variant="outline" size="sm" disabled={!canSubmit} onPress={() => setConfirmAllOpen(true)} />
                  )}
                </View>
              </View>
            )}
            {!selectedClassId && (
              <View style={styles.fallbackExportRow}>
                <Button
                  title="Ekspor Excel"
                  variant="outline"
                  size="sm"
                  onPress={handleOpenExportSheet}
                  accessibilityLabel="Ekspor rekap presensi bulanan ke Excel"
                  leftIcon={
                    <Ionicons
                      name="download-outline"
                      size={16}
                      color={shadcn.foreground}
                    />
                  }
                />
              </View>
            )}
          </Card>
        </StaggerItem>

        {isAdmin ? (
          <FadeSlideView offsetY={6}>
            <Alert
              variant="info"
              title="Mode Rekap TU (Hanya Baca)"
              description="Pengisian presensi dilakukan oleh guru pengampu saat jam pelajaran berlangsung."
              style={styles.alertBanner}
            />
          </FadeSlideView>
        ) : !canSubmit && activeWindow && schedulesLoaded ? (
          <FadeSlideView offsetY={6}>
            <Alert
              variant={activeWindow.status === "NOT_STARTED" ? "warning" : "info"}
              title={
                activeWindow.status === "NOT_STARTED"
                  ? "Presensi Belum Dibuka"
                  : "Presensi Ditutup"
              }
              description={`${activeWindow.reason} (Waktu WIB: ${activeWindow.current_time_wib})`}
              style={styles.alertBanner}
            />
          </FadeSlideView>
        ) : null}

        {/* Banner Sukses & Error */}
        {Boolean(successBanner) && (
          <FadeSlideView offsetY={6}>
            <Alert
              variant="default"
              title="Presensi Berhasil Disimpan"
              description={successBanner!}
              style={styles.alertBanner}
            />
          </FadeSlideView>
        )}

        {Boolean(errorMessage) && items.length > 0 && (
          <FadeSlideView offsetY={6}>
            <Alert
              variant="destructive"
              title="Kendala Menyimpan Presensi"
              description={errorMessage!}
              style={styles.alertBanner}
            />
          </FadeSlideView>
        )}

        {/* State Loading / Error / Empty */}
        {(!schedulesLoaded || (loading && !refreshing)) ? (
          <StateView type="loading" message="Memuat daftar siswa kelas..." />
        ) : !isAdmin && availableClasses.length === 0 ? null : errorMessage && items.length === 0 ? (
          <StateView
            type="error"
            title="Gagal Memuat Data"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchAttendance()}
          />
        ) : items.length === 0 ? (
          <StateView
            type="empty"
            title="Tidak Ada Siswa"
            message="Belum ada data siswa terdaftar di rombongan belajar ini."
          />
        ) : (
          <StaggerItem index={2} style={styles.studentsSection}>
            <View style={[styles.studentsWrapper, isTablet && styles.studentsGridTablet]}>
              {items.map((student) => {
                const currentStatus =
                  attendanceMap[student.student_id]?.status || AttendanceStatus.HADIR;
                const currentNotes = attendanceMap[student.student_id]?.notes || "";
                const isNotesExpanded = Boolean(expandedNotesIds[student.student_id]);
                const hasNotes = currentNotes.trim().length > 0;
                const statusBadge = getStatusBadgeMeta(currentStatus);

                return (
                  <View
                    key={student.student_id}
                    style={[
                      styles.studentCard,
                      isTablet && styles.studentCardTablet,
                      isTablet &&
                        (isDesktopThreeCol
                          ? styles.studentCardThreeCol
                          : styles.studentCardTwoCol),
                    ]}
                  >
                    <View style={styles.studentHeader}>
                      <Avatar
                        name={student.student_name}
                        size="sm"
                        style={styles.studentAvatar}
                      />
                      <View style={styles.studentInfoCol}>
                        <Text style={styles.studentName} numberOfLines={1}>
                          {student.student_name}
                        </Text>
                        <Text style={styles.studentNis}>NIS: {student.nis}</Text>
                      </View>
                      <View
                        style={[
                          styles.statusSummaryPill,
                          { backgroundColor: statusBadge.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusSummaryText,
                            { color: statusBadge.text },
                          ]}
                        >
                          {statusBadge.label}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => toggleNotesForStudent(student.student_id)}
                        style={[
                          styles.notesToggleButton,
                          (hasNotes || isNotesExpanded) &&
                            styles.notesToggleButtonActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isNotesExpanded
                            ? `Tutup catatan untuk ${student.student_name}`
                            : `Buka catatan untuk ${student.student_name}`
                        }
                      >
                        <Ionicons
                          name={
                            hasNotes
                              ? "chatbox-ellipses"
                              : "chatbox-ellipses-outline"
                          }
                          size={18}
                          color={
                            hasNotes || isNotesExpanded
                              ? bento.iceBlueText
                              : shadcn.mutedForeground
                          }
                        />
                      </SpringPressable>
                    </View>

                    {Boolean(student.approved_leave_id) && (
                      <View style={styles.approvedLeaveBadgeRow}>
                        <Badge
                          variant={
                            student.approved_leave_type === LeaveType.SAKIT
                              ? "warning"
                              : "info"
                          }
                          label={
                            student.approved_leave_type === LeaveType.SAKIT
                              ? "Sakit disetujui"
                              : "Izin disetujui"
                          }
                        />
                      </View>
                    )}

                    {/* 4 Pill Kompak 1-Tap (Min 44pt) */}
                    <View accessibilityRole="radiogroup" accessibilityLabel={`Status presensi ${student.student_name}`} style={[styles.toggleRow, !canSubmit && styles.toggleRowLocked]}>
                      {/* HADIR */}
                      <SpringPressable
                        disabled={!canSubmit}
                        style={[
                          styles.toggleButton,
                          currentStatus === AttendanceStatus.HADIR
                            ? styles.toggleHadirActive
                            : styles.toggleButtonInactive,
                        ]}
                        onPress={() =>
                          handleStatusChange(student.student_id, AttendanceStatus.HADIR)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: currentStatus === AttendanceStatus.HADIR, disabled: !canSubmit }}
                        accessibilityLabel={`Hadir untuk ${student.student_name}`}
                      >
                        <Text
                          style={[
                            styles.toggleButtonText,
                            currentStatus === AttendanceStatus.HADIR
                              ? styles.toggleHadirTextActive
                              : styles.toggleButtonTextInactive,
                          ]}
                        >
                          H
                        </Text>
                      </SpringPressable>

                      {/* SAKIT */}
                      <SpringPressable
                        disabled={!canSubmit}
                        style={[
                          styles.toggleButton,
                          currentStatus === AttendanceStatus.SAKIT
                            ? styles.toggleSakitActive
                            : styles.toggleButtonInactive,
                        ]}
                        onPress={() =>
                          handleStatusChange(student.student_id, AttendanceStatus.SAKIT)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: currentStatus === AttendanceStatus.SAKIT, disabled: !canSubmit }}
                        accessibilityLabel={`Sakit untuk ${student.student_name}`}
                      >
                        <Text
                          style={[
                            styles.toggleButtonText,
                            currentStatus === AttendanceStatus.SAKIT
                              ? styles.toggleSakitTextActive
                              : styles.toggleButtonTextInactive,
                          ]}
                        >
                          S
                        </Text>
                      </SpringPressable>

                      {/* IZIN */}
                      <SpringPressable
                        disabled={!canSubmit}
                        style={[
                          styles.toggleButton,
                          currentStatus === AttendanceStatus.IZIN
                            ? styles.toggleIzinActive
                            : styles.toggleButtonInactive,
                        ]}
                        onPress={() =>
                          handleStatusChange(student.student_id, AttendanceStatus.IZIN)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: currentStatus === AttendanceStatus.IZIN, disabled: !canSubmit }}
                        accessibilityLabel={`Izin untuk ${student.student_name}`}
                      >
                        <Text
                          style={[
                            styles.toggleButtonText,
                            currentStatus === AttendanceStatus.IZIN
                              ? styles.toggleIzinTextActive
                              : styles.toggleButtonTextInactive,
                          ]}
                        >
                          I
                        </Text>
                      </SpringPressable>

                      {/* ALPA */}
                      <SpringPressable
                        disabled={!canSubmit}
                        style={[
                          styles.toggleButton,
                          currentStatus === AttendanceStatus.ALPA
                            ? styles.toggleAlpaActive
                            : styles.toggleButtonInactive,
                        ]}
                        onPress={() =>
                          handleStatusChange(student.student_id, AttendanceStatus.ALPA)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: currentStatus === AttendanceStatus.ALPA, disabled: !canSubmit }}
                        accessibilityLabel={`Alpa untuk ${student.student_name}`}
                      >
                        <Text
                          style={[
                            styles.toggleButtonText,
                            currentStatus === AttendanceStatus.ALPA
                              ? styles.toggleAlpaTextActive
                              : styles.toggleButtonTextInactive,
                          ]}
                        >
                          A
                        </Text>
                      </SpringPressable>
                    </View>

                    {/* Input Catatan Tersembunyi Default */}
                    {isNotesExpanded ? (
                      <Input
                        placeholder={
                          canSubmit
                            ? "Catatan kendala / keterangan..."
                            : "Catatan presensi terkunci"
                        }
                        value={currentNotes}
                        editable={canSubmit}
                        onChangeText={(val) =>
                          handleNotesChange(student.student_id, val)
                        }
                        containerStyle={styles.notesInputContainer}
                        style={styles.notesInput}
                        accessibilityLabel={`Catatan presensi untuk ${student.student_name}`}
                      />
                    ) : hasNotes ? (
                      <SpringPressable
                        onPress={() => toggleNotesForStudent(student.student_id)}
                        style={styles.notesPreviewRow}
                        accessibilityRole="button"
                        accessibilityLabel={`Lihat catatan ${student.student_name}`}
                      >
                        <Text style={styles.notesPreviewText} numberOfLines={1}>
                          Catatan: {currentNotes}
                        </Text>
                      </SpringPressable>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {/* Tombol Simpan Utama */}
            <Animated.View
              style={[
                styles.saveWrapper,
                { transform: [{ scale: saveScaleAnim }] },
              ]}
            >
              <Button
                title={
                  saving
                    ? "Menyimpan..."
                    : justSaved
                    ? "Tersimpan"
                    : isAdmin
                    ? "Mode Rekap TU"
                    : !canSubmit
                    ? activeWindow?.status === "NOT_STARTED"
                      ? "Presensi Belum Dibuka"
                      : "Presensi Ditutup"
                    : "Simpan Presensi Kelas"
                }
                disabled={!canSubmit}
                onPress={handleSaveAttendance}
                variant="default"
                size="lg"
                loading={saving}
                leftIcon={
                  justSaved ? (
                    <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  ) : (
                    <Ionicons
                      name="save-outline"
                      size={20}
                      color={shadcn.primaryForeground}
                    />
                  )
                }
                accessibilityLabel="Simpan seluruh data presensi rombel"
                style={[styles.saveMainButton, justSaved && styles.saveMainButtonSaved]}
                textStyle={justSaved ? styles.saveMainButtonTextSaved : undefined}
              />
            </Animated.View>
          </StaggerItem>
        )}
      </ScrollView>

      <Sheet visible={confirmAllOpen} onClose={() => setConfirmAllOpen(false)} title="Tandai semua hadir?">
        <Text>Siswa tanpa izin yang disetujui akan ditandai hadir.</Text>
        <View style={styles.sheetActionsRow}>
          <Button title="Batal" variant="outline" onPress={() => setConfirmAllOpen(false)} />
          <Button title="Tandai hadir" onPress={() => { setConfirmAllOpen(false); handleMarkAllHadir(); }} disabled={!canSubmit} />
        </View>
      </Sheet>
      <Sheet
        visible={isConfirmSheetOpen}
        onClose={closeSheet}
        variant="floating"
        title="Konfirmasi Presensi"
      >
        <View style={styles.sheetBody}>
          {selectedSchedule && (
            <View style={styles.sheetSessionBox}>
              <Ionicons name="book-outline" size={16} color={shadcn.primary} />
              <View style={styles.sheetSessionTextCol}>
                <Text style={styles.sheetSessionTitle} numberOfLines={1}>
                  {selectedSchedule.subject}
                </Text>
                <Text style={styles.sheetSessionMeta} numberOfLines={1}>
                  {DAY_LABELS[selectedSchedule.day_of_week] || selectedSchedule.day_of_week} ·{" "}
                  {selectedSchedule.start_time} - {selectedSchedule.end_time} WIB ·{" "}
                  {selectedSchedule.teacher_name}
                </Text>
              </View>
            </View>
          )}
          <Text style={styles.sheetIntroText}>
            {absentDraftItems.length} siswa tercatat belum hadir pada{" "}
            {formatTanggalId(selectedDate, { includeDay: true })}
            {selectedSchedule
              ? ` untuk pelajaran ${selectedSchedule.subject} (${selectedSchedule.start_time} - ${selectedSchedule.end_time} WIB)`
              : ""}
            . Pastikan status sudah sesuai sebelum disimpan.
          </Text>

          <View style={styles.sheetList}>
            {absentDraftItems.map((entry) => {
              const badgeMeta = getStatusBadgeMeta(entry.status);
              return (
                <View key={entry.student_id} style={styles.verifyStudentRow}>
                  <View style={styles.verifyStudentTextCol}>
                    <Text style={styles.verifyStudentName} numberOfLines={1}>
                      {entry.student_name}
                    </Text>
                    {Boolean(entry.notes) && (
                      <Text style={styles.verifyStudentNotes} numberOfLines={2}>
                        Catatan: {entry.notes}
                      </Text>
                    )}
                  </View>
                  <Badge
                    label={badgeMeta.label}
                    variant={badgeMeta.badgeVariant}
                    style={styles.sheetBadge}
                  />
                </View>
              );
            })}
          </View>

          <View style={styles.switchCard}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>
                Kirim notifikasi sistem otomatis ke orang tua
              </Text>
              <Text style={styles.switchDescription}>
                Wali murid langsung menerima pemberitahuan di NeoSchola
              </Text>
            </View>
            <Switch
              value={notifyGuardians}
              onValueChange={setNotifyGuardians}
              disabled={saving}
              trackColor={{ false: shadcn.secondary, true: shadcn.primary }}
              thumbColor={shadcn.primaryForeground}
              accessibilityLabel="Kirim notifikasi sistem otomatis ke orang tua"
            />
          </View>

          {notifyGuardians && (
            <View style={styles.notifPreviewCard}>
              <View style={styles.notifPreviewHeader}>
                <Ionicons
                  name="information-circle-outline"
                  size={16}
                  color={shadcn.primary}
                />
                <Text style={styles.notifPreviewTitle}>
                  Pratinjau Notifikasi Sistem
                </Text>
              </View>
              <Text style={styles.notifPreviewText}>
                Pesan sistem otomatis akan langsung dikirim ke masing-masing wali murid untuk {absentDraftItems.length} siswa di atas tanpa perlu mengetik.
              </Text>
            </View>
          )}

          {Boolean(modalError) && (
            <Alert
              variant="destructive"
              title="Gagal Menyimpan Presensi"
              description={modalError!}
            />
          )}

          <View style={styles.sheetActionsRow}>
            <Button
              title="Periksa Lagi"
              variant="outline"
              size="md"
              onPress={closeSheet}
              disabled={saving}
              accessibilityLabel="Periksa lagi daftar presensi"
              style={styles.sheetActionBtn}
            />
            <Button
              title={
                notifyGuardians ? "Simpan & Kabari Wali" : "Simpan Tanpa Notif"
              }
              variant="default"
              size="md"
              loading={saving}
              onPress={() => submitBulkAttendance(notifyGuardians)}
              accessibilityLabel={
                notifyGuardians
                  ? "Simpan presensi dan kabari wali murid"
                  : "Simpan presensi tanpa notifikasi"
              }
              style={styles.sheetActionBtn}
            />
          </View>
        </View>
      </Sheet>

      <Sheet
        visible={exportSheetOpen}
        onClose={() => !exportingExcel && setExportSheetOpen(false)}
        variant="floating"
        title="Ekspor Rekap Presensi (.xlsx)"
      >
        <View style={styles.sheetBody}>
          <View style={styles.exportFieldBlock}>
            <Text style={styles.controlLabel}>Periode Bulan</Text>
            <View style={styles.monthStepper}>
              <SpringPressable
                onPress={() =>
                  setExportMonth((prev) => shiftYearMonth(prev, -1))
                }
                style={styles.monthStepperBtn}
                accessibilityRole="button"
                accessibilityLabel="Bulan sebelumnya"
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={shadcn.foreground}
                />
              </SpringPressable>
              <Text style={styles.monthStepperLabel}>
                {formatYearMonthId(exportMonth)}
              </Text>
              <SpringPressable
                onPress={() =>
                  setExportMonth((prev) => shiftYearMonth(prev, 1))
                }
                style={styles.monthStepperBtn}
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
          </View>

          <View style={styles.exportFieldBlock}>
            <Text style={styles.controlLabel}>Cakupan Kelas</Text>
            {canExportSelectedClass ? (
              <View style={styles.exportScopeRow}>
                <SpringPressable
                  onPress={() => setExportSelectedClassOnly(true)}
                  style={[
                    styles.classChip,
                    exportSelectedClassOnly
                      ? styles.classChipSelected
                      : styles.classChipUnselected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Ekspor ${selectedClassOption?.name || "kelas terpilih"}`}
                >
                  <Text
                    style={[
                      styles.classChipText,
                      exportSelectedClassOnly
                        ? styles.classChipTextSelected
                        : styles.classChipTextUnselected,
                    ]}
                  >
                    {selectedClassOption?.name || "Kelas Terpilih"}
                  </Text>
                </SpringPressable>
                <SpringPressable
                  onPress={() => setExportSelectedClassOnly(false)}
                  style={[
                    styles.classChip,
                    !exportSelectedClassOnly
                      ? styles.classChipSelected
                      : styles.classChipUnselected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isAdmin ? "Ekspor semua kelas sekolah" : "Ekspor semua kelas binaan"
                  }
                >
                  <Text
                    style={[
                      styles.classChipText,
                      !exportSelectedClassOnly
                        ? styles.classChipTextSelected
                        : styles.classChipTextUnselected,
                    ]}
                  >
                    {isAdmin ? "Semua Kelas Sekolah" : "Semua Kelas Binaan"}
                  </Text>
                </SpringPressable>
              </View>
            ) : (
              <View style={styles.exportInfoBox}>
                <Ionicons
                  name="school-outline"
                  size={16}
                  color={bento.iceBlueText}
                />
                <Text style={styles.exportInfoText}>
                  {isAdmin
                    ? "Semua kelas sekolah akan diekspor."
                    : "Semua kelas binaan wali kelas Anda akan diekspor."}
                </Text>
              </View>
            )}
          </View>

          {Boolean(exportError) && (
            <Alert
              variant="destructive"
              title="Gagal Mengunduh"
              description={exportError!}
            />
          )}

          {Boolean(exportSuccess) && (
            <Alert
              variant="info"
              title="Berhasil"
              description={exportSuccess!}
            />
          )}

          <Button
            title={exportingExcel ? "Menyiapkan File..." : "Unduh .xlsx"}
            variant="default"
            size="lg"
            loading={exportingExcel}
            onPress={handleDownloadAttendanceExport}
            leftIcon={
              <Ionicons
                name="download-outline"
                size={18}
                color={shadcn.primaryForeground}
              />
            }
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: shadcn.background,
  },
  containerDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
  },
  statsRowTablet: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
  },
  statsRowMobile: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  statCardItemTablet: {
    flex: 1,
    minWidth: 0,
    minHeight: 112,
    paddingVertical: 14,
    paddingHorizontal: 16,
    overflow: "hidden",
    alignSelf: "stretch",
  },
  statCardItemMobile: {
    flex: 1,
    minWidth: 0,
    alignSelf: "stretch",
  },
  controlCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  controlLabel: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    color: shadcn.foreground,
    marginBottom: spacing.xs,
  },
  classChipsRow: {
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  classChip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.xs,
  },
  classChipSelected: {
    backgroundColor: shadcn.primary,
    borderColor: shadcn.primary,
  },
  classChipUnselected: {
    backgroundColor: shadcn.background,
    borderColor: shadcn.border,
  },
  classChipText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    fontWeight: typography.weight.medium,
  },
  classChipTextSelected: {
    fontFamily: typography.family.semibold,
    color: shadcn.primaryForeground,
  },
  classChipTextUnselected: {
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  schedulePickerBlock: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  scheduleHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  scheduleFilterBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.background,
    alignItems: "center",
    justifyContent: "center",
  },
  scheduleFilterBtnActive: {
    backgroundColor: bento.pillSurface,
    borderColor: shadcn.primary,
  },
  scheduleFilterText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  scheduleFilterTextActive: {
    fontFamily: typography.family.semibold,
    color: shadcn.primary,
  },
  scheduleChipsRow: {
    paddingVertical: spacing.xs,
    gap: spacing.xs + 2,
  },
  scheduleCardChip: {
    minWidth: 204,
    maxWidth: 250,
    minHeight: 74,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
    justifyContent: "center",
    gap: 3,
  },
  scheduleChipTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  scheduleChipStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  scheduleChipStatusText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontVariant: ["tabular-nums"],
  },
  scheduleCardChipSelected: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  scheduleCardChipUnselected: {
    backgroundColor: shadcn.background,
    borderColor: shadcn.border,
  },
  scheduleChipSubject: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
  },
  scheduleChipTextSelected: {
    color: bento.obsidianForeground,
  },
  scheduleChipMeta: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    color: shadcn.mutedForeground,
  },
  scheduleChipTeacher: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    color: bento.pastelMutedText,
  },
  scheduleChipMetaSelected: {
    color: bento.obsidianMuted,
  },
  sheetSessionBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.pillSurface,
  },
  sheetSessionTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sheetSessionTitle: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  sheetSessionMeta: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  dateLockCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    marginTop: spacing.xs,
  },
  dateLockLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
    flex: 1,
    minWidth: 220,
  },
  dateIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: shadcn.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  dateTextCol: {
    flex: 1,
    gap: 2,
  },
  dateHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    flexWrap: "wrap",
  },
  datePrimaryText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: shadcn.foreground,
  },
  dateSubtext: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  alertBanner: {
    marginBottom: spacing.md,
  },
  studentsSection: {
    gap: spacing.lg,
  },
  studentsWrapper: {
    gap: spacing.sm,
  },
  studentsGridTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  studentCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.md + 2,
  },
  studentCardTablet: {
    minWidth: 260,
    flexGrow: 1,
  },
  studentCardTwoCol: {
    flexBasis: "48%",
  },
  studentCardThreeCol: {
    flexBasis: "31.5%",
  },
  studentHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  studentAvatar: {
    flexShrink: 0,
  },
  studentInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  studentName: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: shadcn.foreground,
  },
  studentNis: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  statusSummaryPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  statusSummaryText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontVariant: ["tabular-nums"],
  },
  notesToggleButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  notesToggleButtonActive: {
    backgroundColor: bento.iceBlue,
  },
  approvedLeaveBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.xs + 2,
  },
  toggleRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  toggleRowLocked: {
    opacity: 0.65,
  },
  toggleButton: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  toggleButtonInactive: {
    backgroundColor: shadcn.secondary,
    borderColor: shadcn.border,
  },
  toggleButtonText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.bold,
  },
  toggleButtonTextInactive: {
    color: shadcn.mutedForeground,
  },
  toggleHadirActive: {
    backgroundColor: bento.mint,
    borderColor: bento.mintText,
  },
  toggleHadirTextActive: {
    color: bento.mintText,
  },
  toggleSakitActive: {
    backgroundColor: bento.butter,
    borderColor: bento.butterText,
  },
  toggleSakitTextActive: {
    color: bento.butterText,
  },
  toggleIzinActive: {
    backgroundColor: bento.iceBlue,
    borderColor: bento.iceBlueText,
  },
  toggleIzinTextActive: {
    color: bento.iceBlueText,
  },
  toggleAlpaActive: {
    backgroundColor: shadcn.status.danger.bg,
    borderColor: shadcn.status.danger.border,
  },
  toggleAlpaTextActive: {
    color: shadcn.status.danger.text,
  },
  notesInputContainer: {
    marginTop: spacing.sm,
    marginBottom: 0,
  },
  notesInput: {
    marginTop: 0,
  },
  notesPreviewRow: {
    marginTop: spacing.sm,
    minHeight: touchTarget.minHeight,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
  },
  notesPreviewText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
  saveWrapper: {
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  saveMainButton: {
    minHeight: 48,
  },
  saveMainButtonSaved: {
    backgroundColor: "#166534",
    borderColor: "#166534",
  },
  saveMainButtonTextSaved: {
    color: "#FFFFFF",
  },
  sheetBody: {
    gap: spacing.md,
  },
  sheetIntroText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    color: shadcn.mutedForeground,
  },
  sheetList: {
    gap: spacing.xs + 2,
  },
  verifyStudentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.background,
  },
  verifyStudentTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  verifyStudentName: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: shadcn.foreground,
  },
  verifyStudentNotes: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  sheetBadge: {
    flexShrink: 0,
  },
  switchCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    minHeight: touchTarget.minHeight,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.secondary,
  },
  switchTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  switchTitle: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: shadcn.foreground,
  },
  switchDescription: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  notifPreviewCard: {
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: bento.iceBlue,
    backgroundColor: bento.iceBlue,
    gap: spacing.xs,
  },
  notifPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  notifPreviewTitle: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    color: bento.iceBlueText,
  },
  notifPreviewText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
    lineHeight: 18,
  },
  sheetActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sheetActionBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minHeight,
  },
  dateActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    flexShrink: 1,
    maxWidth: "100%",
    minWidth: 0,
    gap: spacing.xs,
  },
  fallbackExportRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: spacing.sm,
  },
  exportFieldBlock: {
    gap: spacing.xs,
  },
  monthStepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: 4,
  },
  monthStepperBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: bento.pillSurface,
  },
  monthStepperLabel: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  exportScopeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  exportInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    backgroundColor: bento.iceBlue,
  },
  exportInfoText: {
    flex: 1,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
});
