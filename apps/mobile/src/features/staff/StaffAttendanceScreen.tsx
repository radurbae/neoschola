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
  Role,
  type Schedule,
  type SessionAttendanceWindow,
} from "@neoschola/shared";
import { useFocusEffect, useRouter } from "expo-router";
import {
  TopUtilityBar,
  Badge,
  Button,
  Input,
  StateView,
  Alert,
  Sheet,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  MOTION,
  useReducedMotion,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import { formatLongDateWib, useI18n } from "../../i18n";
import type { MessageKey } from "../../i18n/messages/id";
import { tr } from "../../i18n/runtime";
import * as api from "../../lib/api";
import type { ClassAttendanceItem } from "../../lib/api";
import {
  StudentAttendanceRow,
  getStatusBadgeMeta,
} from "../attendance/StudentAttendanceRow";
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

const DAY_ORDER: Array<DayOfWeek | "MINGGU"> = [
  "MINGGU",
  DayOfWeek.SENIN,
  DayOfWeek.SELASA,
  DayOfWeek.RABU,
  DayOfWeek.KAMIS,
  DayOfWeek.JUMAT,
  DayOfWeek.SABTU,
];

const DAY_KEYS: Record<string, MessageKey> = {
  SENIN: "attStaff.day.senin",
  SELASA: "attStaff.day.selasa",
  RABU: "attStaff.day.rabu",
  KAMIS: "attStaff.day.kamis",
  JUMAT: "attStaff.day.jumat",
  SABTU: "attStaff.day.sabtu",
  MINGGU: "attStaff.day.minggu",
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
  const dayLabel = tr(DAY_KEYS[schedule.day_of_week] ?? "attStaff.day.senin");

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
      reason: tr("attStaff.window.wrongDay", {
        subject: schedule.subject,
        day: dayLabel,
        start: schedule.start_time,
        end: schedule.end_time,
      }),
    };
  }

  if (minutes < startMinutes) {
    return {
      ...base,
      status: "NOT_STARTED",
      can_submit: false,
      reason: tr("attStaff.window.notStarted", {
        subject: schedule.subject,
        start: schedule.start_time,
        end: schedule.end_time,
      }),
    };
  }

  if (minutes >= endMinutes) {
    return {
      ...base,
      status: "CLOSED",
      can_submit: false,
      reason: tr("attStaff.window.closed", {
        subject: schedule.subject,
        end: schedule.end_time,
      }),
    };
  }

  return {
    ...base,
    status: "OPEN",
    can_submit: true,
    reason: tr("attStaff.window.open", { end: schedule.end_time }),
  };
}

function getChipWindowMeta(
  status: SessionAttendanceWindow["status"],
  isSelected: boolean
): { label: string; bg: string; text: string } {
  if (status === "OPEN") {
    return {
      label: tr("attStaff.status.open"),
      bg: isSelected ? bento.mint : shadcn.status.success.bg,
      text: isSelected ? bento.mintText : shadcn.status.success.text,
    };
  }
  if (status === "NOT_STARTED") {
    return {
      label: tr("attStaff.status.notStarted"),
      bg: isSelected ? bento.butter : shadcn.status.warning.bg,
      text: isSelected ? bento.butterText : shadcn.status.warning.text,
    };
  }
  return {
    label: tr("attStaff.status.closed"),
    bg: isSelected ? bento.obsidianHover : shadcn.status.neutral.bg,
    text: isSelected ? bento.obsidianMuted : shadcn.status.neutral.text,
  };
}

export function StaffAttendanceScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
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

    // Tidak ada jadwal hari ini: jangan pilih sesi dari hari lain otomatis,
    // biarkan guru memilih sendiri agar tidak memicu pesan "hanya hari X".
    if (todaySchedules.length === 0) return null;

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

    const lastEndedToday = [...todaySchedules]
      .filter(
        (s) =>
          getClientSessionWindow(s, selectedDate, nowTick).status === "CLOSED"
      )
      .sort(
        (a, b) => parseTimeToMinutes(b.end_time) - parseTimeToMinutes(a.end_time)
      )[0];
    if (lastEndedToday) return lastEndedToday.id;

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
  const [savedSnapshot, setSavedSnapshot] = useState<Record<string, string>>({});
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
  const [classPickerOpen, setClassPickerOpen] = useState<boolean>(false);
  const [studentQuery, setStudentQuery] = useState<string>("");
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
        err?.message || t("attStaff.error.schedules")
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
        setSavedSnapshot(
          Object.fromEntries(
            Object.entries(initialMap).map(([id, entry]) => [
              id,
              `${entry.status}::${entry.notes.trim()}`,
            ])
          )
        );
        setExpandedNotesIds((prev) =>
          isRefresh ? { ...prev, ...autoExpandedIds } : autoExpandedIds
        );
      } catch (err: any) {
        setErrorMessage(
          err?.message || t("attStaff.error.attendance")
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
        ? t("attStaff.confirm.introSession", {
            subject: selectedSchedule.subject,
            start: selectedSchedule.start_time,
            end: selectedSchedule.end_time,
          })
        : "";
      const savedParams = {
        session: sessionLabel,
        count: String(res.recorded_count),
      };

      const absentCount = absentDraftItems.length;
      let message = t("attStaff.success.saved", savedParams);

      if (absentCount > 0) {
        if (res.notified_count > 0) {
          message = t("attStaff.success.notified", {
            ...savedParams,
            notified: String(res.notified_count),
          });
        } else if (sendNotification && res.notified_count === 0) {
          message = t("attStaff.success.noGuardian", savedParams);
        } else if (!sendNotification) {
          message = t("attStaff.success.silent", savedParams);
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
        err?.message || t("attStaff.error.save");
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
          downloadRes.message || t("attStaff.export.webOnly")
        );
        return;
      }
      setExportSuccess(t("attStaff.export.done", { filename }));
    } catch (err: any) {
      setExportError(err?.message || t("attStaff.export.error"));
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

  const unsavedCount = useMemo(
    () =>
      items.filter((it) => {
        const entry = attendanceMap[it.student_id];
        const current = `${entry?.status || AttendanceStatus.HADIR}::${(
          entry?.notes || ""
        ).trim()}`;
        return current !== savedSnapshot[it.student_id];
      }).length,
    [items, attendanceMap, savedSnapshot]
  );

  const normalizedQuery = studentQuery.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    if (!normalizedQuery) return items;
    return items.filter(
      (it) =>
        it.student_name.toLowerCase().includes(normalizedQuery) ||
        it.nis.toLowerCase().includes(normalizedQuery)
    );
  }, [items, normalizedQuery]);

  const handleSelectClass = (classId: string) => {
    if (classId === selectedClassId) return;
    setSelectedScheduleId(null);
    setShowAllSchedules(false);
    setApiSessionWindow(null);
    if (isAdmin) {
      setSchedulesLoaded(false);
    }
    setSelectedClassId(classId);
  };

  const windowPill = (() => {
    if (isAdmin) {
      return {
        label: t("attStaff.pill.admin"),
        bg: bento.iceBlue,
        text: bento.iceBlueText,
      };
    }
    if (!selectedSchedule || !activeWindow) return null;
    const meta = getChipWindowMeta(activeWindow.status, true);
    return {
      label:
        activeWindow.status === "OPEN"
          ? t("attStaff.window.openPill", { end: activeWindow.end_time })
          : activeWindow.status === "NOT_STARTED"
          ? t("attStaff.window.notStartedPill")
          : t("attStaff.status.closed"),
      bg: meta.bg,
      text: meta.text,
    };
  })();

  return (
    <View
      style={[
        styles.container,
        isTablet && styles.containerDesktop,
        !isTablet &&
          !isAdmin &&
          items.length > 0 &&
          !loading &&
          styles.containerAboveDock,
      ]}
    >
      <View
        style={[
          styles.headerRegion,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: isTablet ? 8 : 4,
          },
          isTablet && styles.headerRegionDesktop,
        ]}
      >
        <TopUtilityBar
          noHorizontalPadding
          title={t("attStaff.title")}
          subtitle={
            isAdmin
              ? t("attStaff.subtitle.admin")
              : t("attStaff.subtitle.teacher")
          }
          rightAction={
            <SpringPressable
              onPress={handleOpenExportSheet}
              style={styles.headerActionBtn}
              accessibilityRole="button"
              accessibilityLabel={t("attStaff.export.a11y")}
            >
              <Ionicons
                name="download-outline"
                size={20}
                color={shadcn.foreground}
              />
            </SpringPressable>
          }
        />

        <View style={styles.contextBar}>
          <View style={styles.contextTopRow}>
            <View style={styles.contextClassCol}>
              {availableClasses.length > 1 ? (
                <SpringPressable
                  onPress={() => setClassPickerOpen(true)}
                  style={styles.classPickerBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t("attStaff.classPicker.a11y", {
                    name: selectedClassOption?.name || t("attStaff.classPicker.none"),
                  })}
                >
                  <Text style={styles.classPickerText} numberOfLines={1}>
                    {selectedClassOption?.name ||
                      t("attStaff.classPicker.choose")}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              ) : (
                <Text style={styles.classPickerText} numberOfLines={1}>
                  {selectedClassOption?.name || t("attStaff.classFallback")}
                </Text>
              )}
              <Text style={styles.contextDate} numberOfLines={1}>
                {formatLongDateWib(language, selectedDate, { includeDay: true })}
              </Text>
            </View>

            {Boolean(windowPill) && (
              <View
                style={[
                  styles.windowPill,
                  { backgroundColor: windowPill!.bg },
                ]}
              >
                <Text
                  style={[styles.windowPillText, { color: windowPill!.text }]}
                >
                  {windowPill!.label}
                </Text>
              </View>
            )}
          </View>

          {!hasTodaySchedules && classSchedules.length > 0 && (
            <View style={styles.contextHintRow}>
              <Ionicons
                name="calendar-outline"
                size={14}
                color={shadcn.mutedForeground}
              />
              <Text style={styles.contextHintText} numberOfLines={2}>
                {t("attStaff.noTodayHint")}
              </Text>
            </View>
          )}

          {displayedSchedules.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.sessionChipsRow}
            >
              {displayedSchedules.map((sch) => {
                const isSelected = sch.id === effectiveScheduleId;
                const dayLabel = t(
                  DAY_KEYS[sch.day_of_week] ?? "attStaff.day.senin"
                );
                return (
                  <SpringPressable
                    key={sch.id}
                    style={[
                      styles.sessionChip,
                      isSelected
                        ? styles.sessionChipSelected
                        : styles.sessionChipUnselected,
                    ]}
                    onPress={() => setSelectedScheduleId(sch.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={t("attStaff.session.a11y", {
                      subject: sch.subject,
                      day: dayLabel,
                      start: sch.start_time,
                      end: sch.end_time,
                      teacher: sch.teacher_name,
                    })}
                  >
                    <Text
                      style={[
                        styles.sessionChipTitle,
                        isSelected && styles.sessionChipTextSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {sch.subject}
                    </Text>
                    <Text
                      style={[
                        styles.sessionChipTime,
                        isSelected && styles.sessionChipTextSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {sch.start_time} - {sch.end_time}
                    </Text>
                  </SpringPressable>
                );
              })}
              {hasTodaySchedules && (
                <SpringPressable
                  onPress={() => setShowAllSchedules((prev) => !prev)}
                  style={styles.sessionChipFilter}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showAllSchedules
                      ? t("attStaff.filter.todayA11y")
                      : t("attStaff.filter.allA11y")
                  }
                >
                  <Text style={styles.sessionChipFilterText}>
                    {showAllSchedules
                      ? t("attStaff.filter.today")
                      : t("attStaff.filter.all")}
                  </Text>
                </SpringPressable>
              )}
            </ScrollView>
          )}

          {Boolean(scheduleError) && (
            <View style={styles.contextAlertRow}>
              <Ionicons
                name="alert-circle"
                size={14}
                color={shadcn.status.danger.text}
              />
              <Text style={styles.contextAlertText} numberOfLines={2}>
                {scheduleError}
              </Text>
            </View>
          )}

          {!isAdmin && selectedSchedule && !canSubmit && activeWindow ? (
            <View style={styles.contextHintRow}>
              <Ionicons
                name="time-outline"
                size={14}
                color={shadcn.mutedForeground}
              />
              <Text style={styles.contextHintText} numberOfLines={2}>
                {activeWindow.reason}
              </Text>
            </View>
          ) : null}
        </View>

        {items.length > 0 && !loading && (
          <Input
            value={studentQuery}
            onChangeText={setStudentQuery}
            placeholder={t("attStaff.search.placeholder")}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel={t("attStaff.search.a11y")}
            containerStyle={styles.searchInputContainer}
            leftAddon={
              <Ionicons
                name="search"
                size={16}
                color={shadcn.mutedForeground}
              />
            }
            rightAddon={
              studentQuery ? (
                <SpringPressable
                  onPress={() => setStudentQuery("")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t("attStaff.search.clear")}
                >
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              ) : null
            }
          />
        )}
      </View>

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: isTablet
              ? layout.tabletPaddingX
              : layout.mobilePaddingX,
            paddingTop: spacing.xs,
            gap: isTablet ? layout.bentoGap : 12,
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
        {Boolean(successBanner) && (
          <FadeSlideView offsetY={6}>
            <Alert
              variant="default"
              title={t("attStaff.success.title")}
              description={successBanner!}
              style={styles.alertBanner}
            />
          </FadeSlideView>
        )}

        {Boolean(errorMessage) && items.length > 0 && (
          <FadeSlideView offsetY={6}>
            <Alert
              variant="destructive"
              title={t("attStaff.error.saveTitle")}
              description={errorMessage!}
              style={styles.alertBanner}
            />
          </FadeSlideView>
        )}

        {!schedulesLoaded || (loading && !refreshing) ? (
          <StateView type="loading" message={t("attStaff.loading")} />
        ) : !isAdmin && availableClasses.length === 0 ? (
          <StateView
            type="empty"
            title={t("attStaff.empty.noSchedule.title")}
            message={t("attStaff.empty.noSchedule.body")}
          />
        ) : errorMessage && items.length === 0 ? (
          <StateView
            type="error"
            title={t("attStaff.error.loadTitle")}
            message={errorMessage}
            actionLabel={t("attStaff.retry")}
            onAction={() => fetchAttendance()}
          />
        ) : items.length === 0 ? (
          <StateView
            type="empty"
            title={t("attStaff.empty.noStudents.title")}
            message={t("attStaff.empty.noStudents.body")}
          />
        ) : filteredItems.length === 0 ? (
          <StateView
            type="empty"
            title={t("attStaff.empty.noMatch.title")}
            message={t("attStaff.empty.noMatch.body", {
              query: studentQuery.trim(),
            })}
            actionLabel={t("attStaff.empty.noMatch.action")}
            onAction={() => setStudentQuery("")}
          />
        ) : (
          <StaggerItem index={0} style={styles.studentsSection}>
            <View style={styles.listHeaderRow}>
              <Text style={styles.listCountText} numberOfLines={1}>
                {normalizedQuery
                  ? t("attStaff.count.filtered", {
                      filtered: String(filteredItems.length),
                      total: String(items.length),
                    })
                  : `${t("attStaff.count.summary", {
                      count: String(items.length),
                    })}${
                      unsavedCount > 0
                        ? ` · ${t("attStaff.count.unsaved", {
                            count: String(unsavedCount),
                          })}`
                        : ` · ${t("attStaff.count.saved")}`
                    }`}
              </Text>
              {canSubmit && !normalizedQuery && (
                <Button
                  title={t("attStaff.markAll")}
                  variant="outline"
                  size="sm"
                  onPress={handleMarkAllHadir}
                  accessibilityLabel={t("attStaff.markAllA11y")}
                />
              )}
            </View>
            <View
              style={[
                styles.studentsWrapper,
                isTablet && styles.studentsGridTablet,
              ]}
            >
              {filteredItems.map((student) => (
                <StudentAttendanceRow
                  key={student.student_id}
                  student={student}
                  status={
                    attendanceMap[student.student_id]?.status ||
                    AttendanceStatus.HADIR
                  }
                  notes={attendanceMap[student.student_id]?.notes || ""}
                  notesExpanded={Boolean(
                    expandedNotesIds[student.student_id]
                  )}
                  canSubmit={canSubmit}
                  readOnly={isAdmin}
                  onStatusChange={(status) =>
                    handleStatusChange(student.student_id, status)
                  }
                  onNotesChange={(notes) =>
                    handleNotesChange(student.student_id, notes)
                  }
                  onToggleNotes={() =>
                    toggleNotesForStudent(student.student_id)
                  }
                  style={[
                    isTablet && styles.studentCardTablet,
                    isTablet &&
                      (isDesktopThreeCol
                        ? styles.studentCardThreeCol
                        : styles.studentCardTwoCol),
                  ]}
                />
              ))}
            </View>
          </StaggerItem>
        )}
      </ScrollView>

      {!isAdmin && items.length > 0 && !loading && (
        <Animated.View
          style={[
            styles.saveBar,
            isTablet && styles.saveBarDesktop,
            { transform: [{ scale: saveScaleAnim }] },
          ]}
        >
          <Text style={styles.saveSummaryText} numberOfLines={1}>
            {t("attStaff.saveSummary", {
              hadir: String(summaryCounts[AttendanceStatus.HADIR]),
              sakit: String(summaryCounts[AttendanceStatus.SAKIT]),
              izin: String(summaryCounts[AttendanceStatus.IZIN]),
              alpa: String(summaryCounts[AttendanceStatus.ALPA]),
            })}
          </Text>
          <Button
            title={
              saving
                ? t("attStaff.save.saving")
                : justSaved
                ? t("attStaff.save.saved")
                : !selectedSchedule
                ? t("attStaff.save.pickSession")
                : !canSubmit
                ? activeWindow?.status === "NOT_STARTED"
                  ? t("attStaff.save.notOpen")
                  : t("attStaff.save.closed")
                : t("attStaff.save.action")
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
            accessibilityLabel={t("attStaff.save.a11y")}
            style={[styles.saveMainButton, justSaved && styles.saveMainButtonSaved]}
            textStyle={justSaved ? styles.saveMainButtonTextSaved : undefined}
          />
        </Animated.View>
      )}

      <Sheet
        visible={classPickerOpen}
        onClose={() => setClassPickerOpen(false)}
        variant="floating"
        title={t("attStaff.classPicker.title")}
      >
        <View style={styles.sheetBody}>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t("attStaff.classPicker.groupA11y")}
            style={styles.sheetList}
          >
            {availableClasses.map((cls) => {
              const isSelected = cls.id === selectedClassId;
              return (
                <SpringPressable
                  key={cls.id}
                  style={[
                    styles.classOption,
                    isSelected && styles.classOptionSelected,
                  ]}
                  onPress={() => {
                    handleSelectClass(cls.id);
                    setClassPickerOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={t("attStaff.classPicker.optionA11y", {
                    name: cls.name,
                  })}
                >
                  <Text
                    style={[
                      styles.classOptionText,
                      isSelected && styles.classOptionTextSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {cls.name}
                  </Text>
                  {isSelected && (
                    <Ionicons
                      name="checkmark"
                      size={16}
                      color={shadcn.primaryForeground}
                    />
                  )}
                </SpringPressable>
              );
            })}
          </View>
        </View>
      </Sheet>
      <Sheet
        visible={isConfirmSheetOpen}
        onClose={closeSheet}
        variant="floating"
        title={t("attStaff.confirm.title")}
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
                  {t("attStaff.confirm.sessionMeta", {
                    day: t(
                      DAY_KEYS[selectedSchedule.day_of_week] ??
                        "attStaff.day.senin"
                    ),
                    start: selectedSchedule.start_time,
                    end: selectedSchedule.end_time,
                    teacher: selectedSchedule.teacher_name,
                  })}
                </Text>
              </View>
            </View>
          )}
          <Text style={styles.sheetIntroText}>
            {t("attStaff.confirm.intro", {
              count: String(absentDraftItems.length),
              date: formatLongDateWib(language, selectedDate, {
                includeDay: true,
              }),
              session: selectedSchedule
                ? t("attStaff.confirm.introSession", {
                    subject: selectedSchedule.subject,
                    start: selectedSchedule.start_time,
                    end: selectedSchedule.end_time,
                  })
                : "",
            })}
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
                        {t("attStaff.confirm.notePrefix", {
                          notes: entry.notes,
                        })}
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
                {t("attStaff.confirm.notifyTitle")}
              </Text>
              <Text style={styles.switchDescription}>
                {t("attStaff.confirm.notifyDesc")}
              </Text>
            </View>
            <Switch
              value={notifyGuardians}
              onValueChange={setNotifyGuardians}
              disabled={saving}
              trackColor={{ false: shadcn.secondary, true: shadcn.primary }}
              thumbColor={shadcn.primaryForeground}
              accessibilityLabel={t("attStaff.confirm.notifyA11y")}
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
                  {t("attStaff.confirm.previewTitle")}
                </Text>
              </View>
              <Text style={styles.notifPreviewText}>
                {t("attStaff.confirm.previewBody", {
                  count: String(absentDraftItems.length),
                })}
              </Text>
            </View>
          )}

          {Boolean(modalError) && (
            <Alert
              variant="destructive"
              title={t("attStaff.confirm.errorTitle")}
              description={modalError!}
            />
          )}

          <View style={styles.sheetActionsRow}>
            <Button
              title={t("attStaff.confirm.review")}
              variant="outline"
              size="md"
              onPress={closeSheet}
              disabled={saving}
              accessibilityLabel={t("attStaff.confirm.reviewA11y")}
              style={styles.sheetActionBtn}
            />
            <Button
              title={
                notifyGuardians
                  ? t("attStaff.confirm.saveNotify")
                  : t("attStaff.confirm.saveNoNotify")
              }
              variant="default"
              size="md"
              loading={saving}
              onPress={() => submitBulkAttendance(notifyGuardians)}
              accessibilityLabel={
                notifyGuardians
                  ? t("attStaff.confirm.saveNotifyA11y")
                  : t("attStaff.confirm.saveNoNotifyA11y")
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
        title={t("attStaff.export.title")}
      >
        <View style={styles.sheetBody}>
          <View style={styles.exportFieldBlock}>
            <Text style={styles.controlLabel}>
              {t("attStaff.export.monthLabel")}
            </Text>
            <View style={styles.monthStepper}>
              <SpringPressable
                onPress={() =>
                  setExportMonth((prev) => shiftYearMonth(prev, -1))
                }
                style={styles.monthStepperBtn}
                accessibilityRole="button"
                accessibilityLabel={t("attStaff.export.prevMonth")}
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
                accessibilityLabel={t("attStaff.export.nextMonth")}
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
            <Text style={styles.controlLabel}>
              {t("attStaff.export.scopeLabel")}
            </Text>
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
                  accessibilityLabel={t("attStaff.export.chipA11y", {
                    name:
                      selectedClassOption?.name ||
                      t("attStaff.export.selectedChip"),
                  })}
                >
                  <Text
                    style={[
                      styles.classChipText,
                      exportSelectedClassOnly
                        ? styles.classChipTextSelected
                        : styles.classChipTextUnselected,
                    ]}
                  >
                    {selectedClassOption?.name ||
                      t("attStaff.export.selectedChip")}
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
                    isAdmin
                      ? t("attStaff.export.allSchoolA11y")
                      : t("attStaff.export.allHomeroomA11y")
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
                    {isAdmin
                      ? t("attStaff.export.allSchool")
                      : t("attStaff.export.allHomeroom")}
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
                    ? t("attStaff.export.infoSchool")
                    : t("attStaff.export.infoHomeroom")}
                </Text>
              </View>
            )}
          </View>

          {Boolean(exportError) && (
            <Alert
              variant="destructive"
              title={t("attStaff.export.downloadError")}
              description={exportError!}
            />
          )}

          {Boolean(exportSuccess) && (
            <Alert
              variant="info"
              title={t("attStaff.export.success")}
              description={exportSuccess!}
            />
          )}

          <Button
            title={
              exportingExcel
                ? t("attStaff.export.preparing")
                : t("attStaff.export.download")
            }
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
  containerAboveDock: {
    paddingBottom: 88,
  },
  headerRegion: {
    backgroundColor: shadcn.background,
    borderBottomWidth: 1,
    borderBottomColor: shadcn.border,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  headerRegionDesktop: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
    backgroundColor: bento.warmCanvas,
  },
  headerActionBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  contextBar: {
    gap: spacing.xs + 2,
  },
  contextTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  contextClassCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  classPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: 32,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  classPickerText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.lg,
    fontWeight: typography.weight.bold,
    color: shadcn.foreground,
    flexShrink: 1,
  },
  contextDate: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  windowPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  windowPillText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontVariant: ["tabular-nums"],
  },
  sessionChipsRow: {
    gap: spacing.xs + 2,
    paddingVertical: 2,
    paddingRight: spacing.lg,
  },
  sessionChip: {
    minWidth: 132,
    maxWidth: 190,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    justifyContent: "center",
    gap: 1,
  },
  sessionChipSelected: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  sessionChipUnselected: {
    backgroundColor: shadcn.background,
    borderColor: shadcn.border,
  },
  sessionChipTitle: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
  },
  sessionChipTime: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  sessionChipTextSelected: {
    color: bento.obsidianForeground,
  },
  sessionChipFilter: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  sessionChipFilterText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  contextAlertRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  contextAlertText: {
    flex: 1,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.status.danger.text,
  },
  contextHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  contextHintText: {
    flex: 1,
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  listScroll: {
    flex: 1,
  },
  searchInputContainer: {
    marginBottom: 0,
  },
  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: touchTarget.minHeight,
  },
  listCountText: {
    flex: 1,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  saveBar: {
    paddingHorizontal: layout.mobilePaddingX,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm + 2,
    gap: spacing.xs + 2,
    backgroundColor: shadcn.card,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
  },
  saveBarDesktop: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: shadcn.border,
  },
  saveSummaryText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  classOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.background,
  },
  classOptionSelected: {
    backgroundColor: shadcn.primary,
    borderColor: shadcn.primary,
  },
  classOptionText: {
    flex: 1,
    fontFamily: typography.family.medium,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  classOptionTextSelected: {
    fontFamily: typography.family.semibold,
    color: shadcn.primaryForeground,
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
  },
  controlLabel: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    color: shadcn.foreground,
    marginBottom: spacing.xs,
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
