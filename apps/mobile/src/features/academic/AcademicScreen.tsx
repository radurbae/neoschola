import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Animated,
  LayoutChangeEvent,
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  DayOfWeek,
  AssessmentType,
  ASSESSMENT_TYPE_LABELS,
  buildSubjectReportSummary,
  type Schedule,
  type Assignment,
  type GradeNote,
  type StudentDashboardResponse,
} from "@neoschola/shared";
import {
  Screen,
  TopUtilityBar,
  PastelStatCard,
  DarkIconRow,
  Tabs,
  Chip,
  Badge,
  Separator,
  ChildSwitcher,
  StateView,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  MOTION,
  useReducedMotion,
} from "../../components/ui";
import { ReportCardPreviewSheet } from "../../components/ReportCardPreviewSheet";
import type { ReportCardPdfData } from "../../lib/reportCardPdf";
import { useAuth } from "../../store/auth";
import { useI18n } from "../../i18n";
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
  shapes,
} from "../../theme/tokens";

type AcademicTab = "JADWAL" | "TUGAS" | "NILAI";
type GradeViewFilter = "REKAP" | "UH" | "UTS" | "UAS";

const DAY_TITLE_KEY: Record<DayOfWeek, string> = {
  [DayOfWeek.SENIN]: "acad.day.monday",
  [DayOfWeek.SELASA]: "acad.day.tuesday",
  [DayOfWeek.RABU]: "acad.day.wednesday",
  [DayOfWeek.KAMIS]: "acad.day.thursday",
  [DayOfWeek.JUMAT]: "acad.day.friday",
  [DayOfWeek.SABTU]: "acad.day.saturday",
};

const ASSESSMENT_LABEL_KEY: Record<string, string> = {
  UH: "acad.exam.uh",
  UTS: "acad.exam.uts",
  UAS: "acad.exam.uas",
};

export default function AcademicScreen() {
  const router = useRouter();
  const { t, formatShortDate } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;

  const {
    students,
    activeStudent,
    activeStudentId,
    setActiveStudentId,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AcademicTab>("JADWAL");
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();

  useEffect(() => {
    if (tabParam === "JADWAL" || tabParam === "TUGAS" || tabParam === "NILAI") {
      setActiveTab(tabParam);
      router.setParams({ tab: undefined });
    }
  }, [tabParam, router]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [grades, setGrades] = useState<GradeNote[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<
    StudentDashboardResponse["attendance_summary"] | null
  >(null);
  const [gradeFilter, setGradeFilter] = useState<GradeViewFilter>("REKAP");
  const [reportSheetOpen, setReportSheetOpen] = useState<boolean>(false);

  const todayDayIndex = new Date().getDay();
  const defaultDay: DayOfWeek =
    todayDayIndex === 2
      ? DayOfWeek.SELASA
      : todayDayIndex === 3
      ? DayOfWeek.RABU
      : todayDayIndex === 4
      ? DayOfWeek.KAMIS
      : todayDayIndex === 5
      ? DayOfWeek.JUMAT
      : DayOfWeek.SENIN;

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(defaultDay);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const dayLayoutsRef = useRef<Partial<Record<DayOfWeek, { x: number; width: number }>>>({});
  const hasInitializedDayPillRef = useRef(false);
  const dayPillX = useRef(new Animated.Value(0)).current;
  const dayPillW = useRef(new Animated.Value(0)).current;
  const [dayPillVisible, setDayPillVisible] = useState(false);

  const moveDayPill = useCallback(
    (target: { x: number; width: number }, immediate: boolean) => {
      if (immediate) {
        dayPillX.setValue(target.x);
        dayPillW.setValue(target.width);
        return;
      }
      Animated.parallel([
        Animated.spring(dayPillX, {
          toValue: target.x,
          ...MOTION.springGlide,
          useNativeDriver: false,
        }),
        Animated.spring(dayPillW, {
          toValue: target.width,
          ...MOTION.springGlide,
          useNativeDriver: false,
        }),
      ]).start();
    },
    [dayPillX, dayPillW]
  );

  useEffect(() => {
    if (!isTablet || activeTab !== "JADWAL") {
      hasInitializedDayPillRef.current = false;
      setDayPillVisible(false);
    }
  }, [isTablet, activeTab]);

  useEffect(() => {
    const target = dayLayoutsRef.current[selectedDay];
    if (target && hasInitializedDayPillRef.current) {
      moveDayPill(target, reducedMotion);
    }
  }, [selectedDay, reducedMotion, moveDayPill]);

  const handleDayLayout = (day: DayOfWeek, event: LayoutChangeEvent) => {
    const { x, width: btnWidth } = event.nativeEvent.layout;
    dayLayoutsRef.current[day] = { x, width: btnWidth };
    if (day === selectedDay) {
      if (!hasInitializedDayPillRef.current) {
        hasInitializedDayPillRef.current = true;
        moveDayPill({ x, width: btnWidth }, true);
        setDayPillVisible(true);
      } else {
        moveDayPill({ x, width: btnWidth }, reducedMotion);
      }
    }
  };

  const fetchAcademicData = useCallback(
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
        const [schedRes, assignRes, gradeRes, dashRes] = await Promise.all([
          api.getSchedule({
            student_id: activeStudent.id,
            class_id: activeStudent.class_id,
          }),
          api.getAssignments({
            student_id: activeStudent.id,
            class_id: activeStudent.class_id,
          }),
          api.getGrades({
            student_id: activeStudent.id,
          }),
          api.getStudentDashboard(activeStudent.id).catch(() => null),
        ]);

        setSchedules(schedRes.schedules || []);
        setAssignments(assignRes.assignments || []);
        setGrades(gradeRes.grades || []);
        setAttendanceSummary(dashRes?.attendance_summary ?? null);
      } catch (err: any) {
        setErrorMessage(err?.message || t("acad.error.load"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeStudent?.id, activeStudent?.class_id]
  );

  useEffect(() => {
    fetchAcademicData();
  }, [fetchAcademicData]);

  const days: DayOfWeek[] = [
    DayOfWeek.SENIN,
    DayOfWeek.SELASA,
    DayOfWeek.RABU,
    DayOfWeek.KAMIS,
    DayOfWeek.JUMAT,
  ];

  const filteredSchedules = schedules.filter(
    (s) => s.day_of_week === selectedDay
  );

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
            paddingTop: isTablet ? 8 : 4,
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
            onRefresh={() => fetchAcademicData(true)}
            tintColor={shadcn.primary}
          />
        }
      >
        <View style={[styles.headerBlock, isTablet && styles.headerBlockTablet]}>
          <View style={isTablet ? styles.headerTitleWrapTablet : undefined}>
            <TopUtilityBar
              noHorizontalPadding
              title={t("acad.title")}
              subtitle={activeStudent ? activeStudent.full_name : undefined}
            />
          </View>

          {students.length > 0 && (
            <ChildSwitcher
              students={students}
              activeStudentId={activeStudentId}
              onSelectStudent={(id) => setActiveStudentId(id)}
              style={isTablet ? styles.childSwitcherTablet : undefined}
            />
          )}
        </View>

        {loading ? (
          <StateView type="loading" message={t("acad.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("acad.error.title")}
            message={errorMessage}
            actionLabel={t("acad.retry")}
            onAction={() => fetchAcademicData()}
          />
        ) : !activeStudent ? (
          <StateView
            type="empty"
            title={t("acad.empty.title")}
            message={t("acad.empty.body")}
            actionLabel={t("acad.reload")}
            onAction={() => fetchAcademicData()}
          />
        ) : (
          <>
            <StaggerItem index={0} style={styles.tabContentContainer}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeading}>
                  {t("acad.summary")}
                </Text>
              </View>

              <View style={[styles.statCardsRow, !isTablet && styles.statCardsRowMobile]}>
                <PastelStatCard
                  tone="iceBlue"
                  value={t("acad.stat.subjects", { count: schedules.length })}
                  label={t("acad.stat.subjectsLabel")}
                  trendText={selectedDay}
                  icon="time-outline"
                  compact={!isTablet}
                  onPress={() => setActiveTab("JADWAL")}
                  style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
                />
                <PastelStatCard
                  tone="lavender"
                  value={t("acad.stat.assignments", {
                    count: assignments.length,
                  })}
                  label={t("acad.stat.assignmentsLabel")}
                  trendText={t("acad.stat.assignmentsTrend")}
                  icon="document-text-outline"
                  compact={!isTablet}
                  onPress={() => setActiveTab("TUGAS")}
                  style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
                />
                <PastelStatCard
                  tone="mint"
                  value={t("acad.stat.exams", { count: grades.length })}
                  label={t("acad.stat.examsLabel")}
                  trendText={t("acad.stat.examsTrend")}
                  icon="ribbon-outline"
                  compact={!isTablet}
                  onPress={() => setActiveTab("NILAI")}
                  style={isTablet ? styles.statCardItemTablet : styles.statCardItemMobile}
                />
              </View>
            </StaggerItem>

            <StaggerItem index={1} style={styles.tabContentContainer}>
              {/* Segmented Tab Navigation dengan Komponen Tabs sliding thumb */}
              <View style={styles.tabBarWrapper}>
                <Tabs
                  value={activeTab}
                  onValueChange={(val) => setActiveTab(val as AcademicTab)}
                  items={[
                    { value: "JADWAL", label: t("acad.tab.schedule") },
                    {
                      value: "TUGAS",
                      label: t("acad.tab.assignments"),
                      count: assignments.length > 0 ? assignments.length : undefined,
                    },
                    { value: "NILAI", label: t("acad.tab.grades") },
                  ]}
                />
              </View>

              <FadeSlideView transitionKey={activeTab} offsetY={8} style={styles.tabContentContainer}>
                {/* TAB 1: JADWAL PELAJARAN */}
                {activeTab === "JADWAL" && (
                  <View style={styles.tabContentContainer}>
                    {isTablet ? (
                      <>
                        <View
                          style={styles.weekStripContainer}
                          accessibilityRole="tablist"
                        >
                          {dayPillVisible && (
                            <Animated.View
                              pointerEvents="none"
                              style={[
                                styles.weekStripActivePill,
                                {
                                  width: dayPillW,
                                  transform: [{ translateX: dayPillX }],
                                },
                              ]}
                            />
                          )}
                          {days.map((day) => {
                            const isSelected = selectedDay === day;
                            const dayLabel = t(
                              DAY_TITLE_KEY[day] as "acad.day.monday"
                            );
                            return (
                              <SpringPressable
                                key={day}
                                onPress={() => setSelectedDay(day)}
                                onLayout={(e) => handleDayLayout(day, e)}
                                style={[
                                  styles.weekStripButton,
                                  isSelected &&
                                    !dayPillVisible &&
                                    styles.weekStripButtonActive,
                                ]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isSelected }}
                                accessibilityLabel={t("acad.day.a11y", {
                                  day: dayLabel,
                                })}
                              >
                                <Text
                                  style={[
                                    styles.weekStripText,
                                    isSelected && styles.weekStripTextActive,
                                  ]}
                                >
                                  {dayLabel}
                                </Text>
                              </SpringPressable>
                            );
                          })}
                        </View>

                        <FadeSlideView
                          transitionKey={selectedDay}
                          offsetY={6}
                          style={styles.scheduleTrayDesktop}
                        >
                          {filteredSchedules.length === 0 ? (
                            <View style={styles.scheduleInnerCardDesktop}>
                              <View style={styles.emptyInlineRow}>
                                <Text style={styles.emptyInlineText}>
                                  {t("acad.emptySchedule", {
                                    day: t(
                                      DAY_TITLE_KEY[
                                        selectedDay
                                      ] as "acad.day.monday"
                                    ),
                                  })}
                                </Text>
                              </View>
                            </View>
                          ) : (
                            filteredSchedules.map((schedule) => {
                              const rawRoom = (schedule.room || "").trim();
                              const roomValue = rawRoom
                                .replace(/^ruang\s*[:\-]?\s*/i, "")
                                .trim();
                              const roomSubtitle = roomValue
                                ? t("acad.teacher.room", {
                                    teacher: schedule.teacher_name,
                                    room: roomValue,
                                  })
                                : rawRoom
                                ? t("acad.teacher.roomRaw", {
                                    teacher: schedule.teacher_name,
                                    room: rawRoom,
                                  })
                                : t("acad.teacher.only", {
                                    teacher: schedule.teacher_name,
                                  });
                              return (
                                <View
                                  key={schedule.id}
                                  style={styles.scheduleInnerCardDesktop}
                                >
                                  <DarkIconRow
                                    icon="book-outline"
                                    title={schedule.subject}
                                    subtitle={roomSubtitle}
                                    rightPrimary={`${schedule.start_time} - ${schedule.end_time}`}
                                    rightSecondary="WIB"
                                    accessibilityLabel={t("acad.schedule.a11y", {
                                      subject: schedule.subject,
                                      start: schedule.start_time,
                                      end: schedule.end_time,
                                    })}
                                  />
                                </View>
                              );
                            })
                          )}
                        </FadeSlideView>
                      </>
                    ) : (
                      <>
                        {/* Day filter selector menggunakan Chip horizontal */}
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          style={styles.daySelectorScroll}
                          contentContainerStyle={styles.daySelectorRow}
                        >
                          {days.map((day) => (
                            <Chip
                              key={day}
                              label={t(
                                DAY_TITLE_KEY[day] as "acad.day.monday"
                              )}
                              selected={selectedDay === day}
                              onPress={() => setSelectedDay(day)}
                              accessibilityLabel={t("acad.day.a11y", {
                                day: t(DAY_TITLE_KEY[day] as "acad.day.monday"),
                              })}
                            />
                          ))}
                        </ScrollView>

                        <FadeSlideView
                          transitionKey={selectedDay}
                          offsetY={6}
                          style={styles.listCard}
                        >
                          {filteredSchedules.length === 0 ? (
                            <View style={styles.emptyInlineRow}>
                              <Text style={styles.emptyInlineText}>
                                {t("acad.emptySchedule", {
                                  day: t(
                                    DAY_TITLE_KEY[
                                      selectedDay
                                    ] as "acad.day.monday"
                                  ),
                                })}
                              </Text>
                            </View>
                          ) : (
                            filteredSchedules.map((schedule, idx) => {
                              const rawRoom = (schedule.room || "").trim();
                              const roomValue = rawRoom
                                .replace(/^ruang\s*[:\-]?\s*/i, "")
                                .trim();
                              const roomSubtitle = roomValue
                                ? t("acad.teacher.room", {
                                    teacher: schedule.teacher_name,
                                    room: roomValue,
                                  })
                                : rawRoom
                                ? t("acad.teacher.roomRaw", {
                                    teacher: schedule.teacher_name,
                                    room: rawRoom,
                                  })
                                : t("acad.teacher.only", {
                                    teacher: schedule.teacher_name,
                                  });
                              return (
                                <React.Fragment key={schedule.id}>
                                  {idx > 0 && <Separator />}
                                  <DarkIconRow
                                    icon="book-outline"
                                    title={schedule.subject}
                                    subtitle={roomSubtitle}
                                    rightPrimary={`${schedule.start_time} - ${schedule.end_time}`}
                                    rightSecondary="WIB"
                                    accessibilityLabel={t("acad.schedule.a11y", {
                                      subject: schedule.subject,
                                      start: schedule.start_time,
                                      end: schedule.end_time,
                                    })}
                                  />
                                </React.Fragment>
                              );
                            })
                          )}
                        </FadeSlideView>
                      </>
                    )}
                  </View>
                )}

                {/* TAB 2: TUGAS & PR */}
                {activeTab === "TUGAS" && (
                  <View style={styles.tabContentContainer}>
                    <View
                      style={[
                        styles.listCard,
                        isTablet && styles.desktopCardShadow,
                      ]}
                    >
                      {assignments.length === 0 ? (
                        <View style={styles.emptyInlineRow}>
                          <Text style={styles.emptyInlineText}>
                            {t("acad.emptyAssignments")}
                          </Text>
                        </View>
                      ) : (
                        assignments.map((assignment, idx) => (
                          <React.Fragment key={assignment.id}>
                            {idx > 0 && <Separator />}
                            <DarkIconRow
                              icon="document-text-outline"
                              title={assignment.title}
                              subtitle={`${t("acad.assignment.meta", {
                                subject: assignment.subject,
                                by:
                                  assignment.assigned_by_name ||
                                  assignment.assigned_by,
                              })}${
                                assignment.description
                                  ? ` • ${assignment.description}`
                                  : ""
                              }`}
                              rightPrimary={formatShortDate(assignment.due_date)}
                              rightSecondary={t("acad.due")}
                              rightSecondaryTone="warning"
                              accessibilityLabel={t("acad.assignment.a11y", {
                                title: assignment.title,
                                date: formatShortDate(assignment.due_date),
                              })}
                            />
                          </React.Fragment>
                        ))
                      )}
                    </View>
                  </View>
                )}

                {/* TAB 3: NILAI UJIAN (UH, UTS, UAS) & RAPOR DIGITAL */}
                {activeTab === "NILAI" && (
                  <View style={styles.tabContentContainer}>
                    {grades.length === 0 ? (
                      <View
                        style={[
                          styles.listCard,
                          isTablet && styles.desktopCardShadow,
                        ]}
                      >
                        <View style={styles.emptyInlineRow}>
                          <Text style={styles.emptyInlineText}>
                            {t("acad.emptyGrades")}
                          </Text>
                        </View>
                      </View>
                    ) : (
                      (() => {
                        const reportRows = buildSubjectReportSummary(grades);
                        const overallAvgRaw =
                          reportRows.length > 0
                            ? reportRows.reduce((s, r) => s + r.finalScore, 0) /
                              reportRows.length
                            : 0;
                        const overallAvg = Math.round(overallAvgRaw * 10) / 10;
                        const avgDisplay = Number.isInteger(overallAvg)
                          ? String(overallAvg)
                          : overallAvg.toFixed(1);
                        const latestMeta = grades[0];

                        const uhCount = grades.filter(
                          (g) => (g.assessment_type || "UH") === "UH"
                        ).length;
                        const utsCount = grades.filter(
                          (g) => g.assessment_type === "UTS"
                        ).length;
                        const uasCount = grades.filter(
                          (g) => g.assessment_type === "UAS"
                        ).length;

                        const filteredExamGrades =
                          gradeFilter === "REKAP"
                            ? grades
                            : grades.filter(
                                (g) =>
                                  (g.assessment_type || "UH") === gradeFilter
                              );

                        const sortedReport = [...reportRows].sort(
                          (a, b) => a.finalScore - b.finalScore
                        );
                        const hasLowScore = sortedReport[0]?.finalScore < 80;
                        const spotlightRow = hasLowScore
                          ? sortedReport[0]
                          : sortedReport.find((r) => Boolean(r.latestNotes)) ||
                            sortedReport[0];

                        const reportPdfData: ReportCardPdfData = {
                          studentName: activeStudent.full_name,
                          nis: activeStudent.nis,
                          className:
                            activeStudent.class_name ||
                            t("acad.classFallback"),
                          homeroomTeacher:
                            activeStudent.homeroom_teacher_name ||
                            latestMeta.teacher_name,
                          semester: latestMeta.semester,
                          academicYear: latestMeta.academic_year,
                          rows: reportRows,
                          overallAverage: Math.round(overallAvg),
                          attendanceSummary: attendanceSummary || undefined,
                        };

                        const getProgressColor = (score: number) => {
                          if (score >= 85) return bento.mintText;
                          if (score >= 75) return bento.iceBlueActive;
                          return bento.butterText;
                        };

                        const getScoreBadge = (score: number) => {
                          if (score >= 90) {
                            return {
                              label: t("acad.grade.a"),
                              bg: bento.mint,
                              text: bento.mintText,
                            };
                          }
                          if (score >= 80) {
                            return {
                              label: t("acad.grade.b"),
                              bg: bento.iceBlue,
                              text: bento.iceBlueText,
                            };
                          }
                          if (score >= 70) {
                            return {
                              label: t("acad.grade.c"),
                              bg: bento.butter,
                              text: bento.butterText,
                            };
                          }
                          return {
                            label: t("acad.grade.d"),
                            bg: shadcn.status.danger.bg,
                            text: shadcn.status.danger.text,
                          };
                        };

                        const fmtOpt = (val: number | null) =>
                          val === null
                            ? "-"
                            : Number.isInteger(val)
                            ? String(val)
                            : val.toFixed(1);

                        return (
                          <View style={styles.gradesStack}>
                            {/* Hero Nilai Ujian + Tombol Rapor PDF */}
                            <View style={styles.gradeHeroCard}>
                              <View style={styles.gradeHeroTopRow}>
                                <View style={styles.gradeHeroTextCol}>
                                  <Text style={styles.gradeHeroEyebrow}>
                                    {t("acad.hero.eyebrow")}
                                  </Text>
                                  <View style={styles.gradeHeroScoreRow}>
                                    <Text style={styles.gradeHeroScore}>
                                      {avgDisplay}
                                    </Text>
                                    <Text style={styles.gradeHeroScale}>
                                      / 100
                                    </Text>
                                  </View>
                                </View>
                                <SpringPressable
                                  onPress={() => setReportSheetOpen(true)}
                                  style={styles.reportPdfButton}
                                  accessibilityRole="button"
                                  accessibilityLabel={t("acad.hero.reportA11y")}
                                >
                                  <Ionicons
                                    name="document-text-outline"
                                    size={16}
                                    color={bento.obsidianForeground}
                                  />
                                  <Text style={styles.reportPdfButtonText}>
                                    {t("acad.hero.report")}
                                  </Text>
                                </SpringPressable>
                              </View>
                              <Text style={styles.gradeHeroMeta}>
                                {t("acad.hero.meta", {
                                  semester: latestMeta.semester,
                                  year: latestMeta.academic_year,
                                  count: reportRows.length,
                                })}
                              </Text>
                            </View>

                            {/* Filter Jenis Ujian: Rekap | UH | UTS | UAS */}
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              style={styles.daySelectorScroll}
                              contentContainerStyle={styles.daySelectorRow}
                            >
                              <Chip
                                label={t("acad.filter.report")}
                                count={reportRows.length}
                                selected={gradeFilter === "REKAP"}
                                onPress={() => setGradeFilter("REKAP")}
                                accessibilityLabel={t("acad.filter.reportA11y")}
                              />
                              <Chip
                                label={t("acad.filter.uh")}
                                count={uhCount}
                                selected={gradeFilter === "UH"}
                                onPress={() => setGradeFilter("UH")}
                                accessibilityLabel={t("acad.filter.uhA11y", {
                                  count: uhCount,
                                })}
                              />
                              <Chip
                                label="UTS"
                                count={utsCount}
                                selected={gradeFilter === "UTS"}
                                onPress={() => setGradeFilter("UTS")}
                                accessibilityLabel={t("acad.filter.utsA11y", {
                                  count: utsCount,
                                })}
                              />
                              <Chip
                                label="UAS"
                                count={uasCount}
                                selected={gradeFilter === "UAS"}
                                onPress={() => setGradeFilter("UAS")}
                                accessibilityLabel={t("acad.filter.uasA11y", {
                                  count: uasCount,
                                })}
                              />
                            </ScrollView>

                            {/* Kartu Perlu Perhatian / Catatan Guru */}
                            {gradeFilter === "REKAP" && spotlightRow && (
                              <View
                                style={[
                                  styles.gradeSpotlightCard,
                                  hasLowScore
                                    ? styles.gradeSpotlightWarning
                                    : styles.gradeSpotlightNeutral,
                                ]}
                              >
                                <View style={styles.gradeSpotlightHeader}>
                                  <View
                                    style={[
                                      styles.gradeSpotlightPill,
                                      {
                                        backgroundColor: hasLowScore
                                          ? bento.butter
                                          : bento.mint,
                                      },
                                    ]}
                                  >
                                    <Ionicons
                                      name={
                                        hasLowScore
                                          ? "alert-circle-outline"
                                          : "chatbox-ellipses-outline"
                                      }
                                      size={14}
                                      color={
                                        hasLowScore
                                          ? bento.butterText
                                          : bento.mintText
                                      }
                                    />
                                    <Text
                                      style={[
                                        styles.gradeSpotlightPillText,
                                        {
                                          color: hasLowScore
                                            ? bento.butterText
                                            : bento.mintText,
                                        },
                                      ]}
                                    >
                                      {hasLowScore
                                        ? t("acad.spotlight.attention")
                                        : t("acad.spotlight.note")}
                                    </Text>
                                  </View>
                                  <Text style={styles.gradeSpotlightScore}>
                                    {spotlightRow.finalScore} / 100
                                  </Text>
                                </View>

                                <Text style={styles.gradeSpotlightSubject}>
                                  {spotlightRow.subject}
                                </Text>
                                <Text style={styles.gradeSpotlightTeacher}>
                                  {spotlightRow.teacherName ||
                                    t("acad.teacherFallback")}{" "}
                                  {t("acad.spotlight.meta", {
                                    semester: spotlightRow.semester,
                                    year: spotlightRow.academicYear,
                                  })}
                                </Text>
                                <Text style={styles.gradeSpotlightNote}>
                                  {spotlightRow.latestNotes ||
                                    t("acad.spotlight.noNote")}
                                </Text>
                              </View>
                            )}

                            {/* Daftar Rekap per Mapel atau Rincian per Jenis Ujian */}
                            <View style={styles.gradeSectionHeaderRow}>
                              <Text style={styles.sectionHeading}>
                                {gradeFilter === "REKAP"
                                  ? t("acad.section.perSubject")
                                  : t("acad.section.grades", {
                                      type: t(
                                        ASSESSMENT_LABEL_KEY[
                                          gradeFilter
                                        ] as "acad.exam.uh"
                                      ),
                                    })}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.listCard,
                                isTablet && styles.desktopCardShadow,
                              ]}
                            >
                              {gradeFilter === "REKAP" ? (
                                reportRows.map((row, idx) => {
                                  const badge = getScoreBadge(row.finalScore);
                                  const barColor = getProgressColor(
                                    row.finalScore
                                  );
                                  const clampedWidth = `${Math.max(
                                    0,
                                    Math.min(100, row.finalScore)
                                  )}%` as `${number}%`;

                                  return (
                                    <React.Fragment key={row.subject}>
                                      {idx > 0 && <Separator />}
                                      <View style={styles.gradeItemRow}>
                                        <View style={styles.gradeItemTop}>
                                          <View style={styles.gradeItemTitleCol}>
                                            <Text style={styles.gradeItemSubject}>
                                              {row.subject}
                                            </Text>
                                            <Text style={styles.gradeItemMeta}>
                                              {t("acad.grade.meta", {
                                                semester: row.semester,
                                                year: row.academicYear,
                                                teacher:
                                                  row.teacherName ||
                                                  t("acad.teacherFallback"),
                                              })}
                                            </Text>
                                          </View>
                                          <View style={styles.gradeItemRightCol}>
                                            <Text style={styles.gradeItemScore}>
                                              {row.finalScore}
                                            </Text>
                                            <View
                                              style={[
                                                styles.gradeItemStatusPill,
                                                { backgroundColor: badge.bg },
                                              ]}
                                            >
                                              <Text
                                                style={[
                                                  styles.gradeItemStatusText,
                                                  { color: badge.text },
                                                ]}
                                              >
                                                {badge.label}
                                              </Text>
                                            </View>
                                          </View>
                                        </View>

                                        {/* Breakdown UH / UTS / UAS */}
                                        <View style={styles.examBreakdownRow}>
                                          <View style={styles.examChipCell}>
                                            <Text style={styles.examChipLabel}>
                                              UH{row.uhScores.length > 1 ? ` (${row.uhScores.length}x)` : ""}
                                            </Text>
                                            <Text style={styles.examChipVal}>
                                              {fmtOpt(row.uhAvg)}
                                            </Text>
                                          </View>
                                          <View style={styles.examChipCell}>
                                            <Text style={styles.examChipLabel}>
                                              UTS
                                            </Text>
                                            <Text style={styles.examChipVal}>
                                              {fmtOpt(row.utsScore)}
                                            </Text>
                                          </View>
                                          <View style={styles.examChipCell}>
                                            <Text style={styles.examChipLabel}>
                                              UAS
                                            </Text>
                                            <Text style={styles.examChipVal}>
                                              {fmtOpt(row.uasScore)}
                                            </Text>
                                          </View>
                                        </View>

                                        <View style={styles.gradeProgressTrack}>
                                          <View
                                            style={[
                                              styles.gradeProgressFill,
                                              {
                                                width: clampedWidth,
                                                backgroundColor: barColor,
                                              },
                                            ]}
                                          />
                                        </View>

                                        {Boolean(row.latestNotes) && (
                                          <Text style={styles.gradeItemNote}>
                                            {row.latestNotes}
                                          </Text>
                                        )}
                                      </View>
                                    </React.Fragment>
                                  );
                                })
                              ) : filteredExamGrades.length === 0 ? (
                                <View style={styles.emptyInlineRow}>
                                  <Text style={styles.emptyInlineText}>
                                    {t("acad.emptyExam", {
                                      type: t(
                                        ASSESSMENT_LABEL_KEY[
                                          gradeFilter
                                        ] as "acad.exam.uh"
                                      ),
                                    })}
                                  </Text>
                                </View>
                              ) : (
                                filteredExamGrades.map((grade, idx) => {
                                  const badge = getScoreBadge(grade.score);
                                  const barColor = getProgressColor(grade.score);
                                  const clampedWidth = `${Math.max(
                                    0,
                                    Math.min(100, grade.score)
                                  )}%` as `${number}%`;
                                  const examTag =
                                    grade.assessment_type || AssessmentType.UH;

                                  return (
                                    <React.Fragment key={grade.id}>
                                      {idx > 0 && <Separator />}
                                      <View style={styles.gradeItemRow}>
                                        <View style={styles.gradeItemTop}>
                                          <View style={styles.gradeItemTitleCol}>
                                            <View style={styles.examTitleBadgeRow}>
                                              <Badge
                                                label={examTag}
                                                variant={
                                                  examTag === "UAS"
                                                    ? "default"
                                                    : examTag === "UTS"
                                                    ? "warning"
                                                    : "info"
                                                }
                                              />
                                              <Text
                                                style={styles.gradeItemSubject}
                                                numberOfLines={1}
                                              >
                                                {grade.subject}
                                              </Text>
                                            </View>
                                            <Text style={styles.gradeItemMeta}>
                                              {grade.assessment_title
                                                ? `${grade.assessment_title} · `
                                                : ""}
                                              {grade.teacher_name ||
                                                t("acad.teacherFallback")}
                                            </Text>
                                          </View>
                                          <View style={styles.gradeItemRightCol}>
                                            <Text style={styles.gradeItemScore}>
                                              {grade.score}
                                            </Text>
                                            <View
                                              style={[
                                                styles.gradeItemStatusPill,
                                                { backgroundColor: badge.bg },
                                              ]}
                                            >
                                              <Text
                                                style={[
                                                  styles.gradeItemStatusText,
                                                  { color: badge.text },
                                                ]}
                                              >
                                                {badge.label}
                                              </Text>
                                            </View>
                                          </View>
                                        </View>

                                        <View style={styles.gradeProgressTrack}>
                                          <View
                                            style={[
                                              styles.gradeProgressFill,
                                              {
                                                width: clampedWidth,
                                                backgroundColor: barColor,
                                              },
                                            ]}
                                          />
                                        </View>

                                        {Boolean(grade.notes?.trim()) && (
                                          <Text style={styles.gradeItemNote}>
                                            {grade.notes}
                                          </Text>
                                        )}
                                      </View>
                                    </React.Fragment>
                                  );
                                })
                              )}
                            </View>

                            <ReportCardPreviewSheet
                              visible={reportSheetOpen}
                              onClose={() => setReportSheetOpen(false)}
                              data={reportPdfData}
                            />
                          </View>
                        );
                      })()
                    )}
                  </View>
                )}
              </FadeSlideView>
            </StaggerItem>
          </>
        )}
      </ScrollView>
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
  headerBlock: {
    gap: 12,
  },
  headerBlockTablet: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
  },
  headerTitleWrapTablet: {
    flex: 1,
    minWidth: 180,
  },
  childSwitcherTablet: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: "100%",
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    gap: layout.sectionGap,
  },
  scrollContentTablet: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
  },
  sectionHeaderRow: {
    marginBottom: spacing.xs,
  },
  sectionHeading: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  statCardsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
  },
  statCardsRowMobile: {
    gap: 8,
  },
  statCardItemTablet: {
    flex: 1,
    minWidth: 0,
    minHeight: 108,
    padding: 16,
    alignSelf: "stretch",
  },
  statCardItemMobile: {
    flex: 1,
    minWidth: 0,
    alignSelf: "stretch",
  },
  tabBarWrapper: {
    marginTop: spacing.xs,
  },
  tabContentContainer: {
    width: "100%",
    gap: spacing.sm,
  },
  daySelectorScroll: {
    flexGrow: 0,
  },
  daySelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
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
  desktopCardShadow: {
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)",
        } as any)
      : {}),
  },
  weekStripContainer: {
    position: "relative",
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: shapes.card,
    padding: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: shadcn.border,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05)",
        } as any)
      : {}),
  },
  weekStripActivePill: {
    position: "absolute",
    top: 6,
    bottom: 6,
    left: 0,
    borderRadius: shapes.inset,
    backgroundColor: "#1D4ED8",
  },
  weekStripButton: {
    zIndex: 1,
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: 14,
    borderRadius: shapes.inset,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  weekStripButtonActive: {
    backgroundColor: "#1D4ED8",
  },
  weekStripText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: "#3F3F46",
  },
  weekStripTextActive: {
    fontFamily: typography.family.bold,
    color: "#FFFFFF",
  },
  scheduleTrayDesktop: {
    width: "100%",
    backgroundColor: "#EFEFEB",
    borderRadius: radius.xxl,
    padding: 12,
    gap: 8,
  },
  scheduleInnerCardDesktop: {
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
  gradesStack: {
    gap: spacing.md,
  },
  gradeHeroCard: {
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xxl,
    padding: layout.heroPadding,
    gap: spacing.sm,
  },
  gradeHeroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  gradeHeroTextCol: {
    flex: 1,
    minWidth: 0,
  },
  gradeHeroEyebrow: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  gradeHeroScoreRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 4,
  },
  gradeHeroScore: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  gradeHeroScale: {
    fontSize: typography.size.base,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
    color: bento.pastelMutedText,
  },
  gradeHeroIconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  reportPdfButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  reportPdfButtonText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  examBreakdownRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  examChipCell: {
    flex: 1,
    minWidth: 0,
    backgroundColor: bento.pillSurface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  examChipLabel: {
    fontSize: 12,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  examChipVal: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  examTitleBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  gradeHeroMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  gradeSpotlightCard: {
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    borderWidth: 1,
    gap: spacing.xs,
  },
  gradeSpotlightWarning: {
    backgroundColor: bento.surface,
    borderColor: shadcn.status.warning.border,
  },
  gradeSpotlightNeutral: {
    backgroundColor: bento.surface,
    borderColor: shadcn.border,
  },
  gradeSpotlightHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: 2,
  },
  gradeSpotlightPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  gradeSpotlightPillText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
  },
  gradeSpotlightScore: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  gradeSpotlightSubject: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  gradeSpotlightTeacher: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  gradeSpotlightNote: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
    marginTop: 4,
  },
  gradeSectionHeaderRow: {
    marginTop: spacing.xs,
  },
  gradeItemRow: {
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  gradeItemTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  gradeItemTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  gradeItemSubject: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  gradeItemMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  gradeItemRightCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexShrink: 0,
  },
  gradeItemScore: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  gradeItemStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  gradeItemStatusText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
  },
  gradeProgressTrack: {
    height: 8,
    width: "100%",
    borderRadius: radius.full,
    backgroundColor: shadcn.secondary,
    overflow: "hidden",
  },
  gradeProgressFill: {
    height: "100%",
    borderRadius: radius.full,
  },
  gradeItemNote: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
});
