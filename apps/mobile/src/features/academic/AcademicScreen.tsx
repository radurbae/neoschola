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
  formatTanggalId,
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

type AcademicTab = "JADWAL" | "TUGAS" | "NILAI";
type GradeViewFilter = "REKAP" | "UH" | "UTS" | "UAS";

const DAY_TITLE_MAP: Record<DayOfWeek, string> = {
  [DayOfWeek.SENIN]: "Senin",
  [DayOfWeek.SELASA]: "Selasa",
  [DayOfWeek.RABU]: "Rabu",
  [DayOfWeek.KAMIS]: "Kamis",
  [DayOfWeek.JUMAT]: "Jumat",
  [DayOfWeek.SABTU]: "Sabtu",
};

export default function AcademicScreen() {
  const router = useRouter();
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
        setErrorMessage(
          err?.message ||
            "Gagal memuat informasi akademik. Periksa koneksi internet Anda."
        );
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
              title="Akademik"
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
          <StateView
            type="loading"
            message="Memuat data akademik peserta didik..."
          />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Akademik"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchAcademicData()}
          />
        ) : !activeStudent ? (
          <StateView
            type="empty"
            title="Peserta Didik Belum Dipilih"
            message="Silakan pilih anak asuh untuk memantau jadwal dan perkembangannya."
            actionLabel="Muat Ulang"
            onAction={() => fetchAcademicData()}
          />
        ) : (
          <>
            <StaggerItem index={0} style={styles.tabContentContainer}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeading}>Ringkasan Akademik</Text>
              </View>

              {isTablet ? (
                <View style={styles.statCardsRowTablet}>
                  <PastelStatCard
                    tone="iceBlue"
                    value={`${schedules.length} Mapel`}
                    label="Jadwal Belajar"
                    trendText={selectedDay}
                    icon="time-outline"
                    style={styles.statCardItemTablet}
                  />
                  <PastelStatCard
                    tone="lavender"
                    value={`${assignments.length} Tugas`}
                    label="Tugas Aktif"
                    trendText="PR dan Tugas"
                    icon="document-text-outline"
                    style={styles.statCardItemTablet}
                  />
                  <PastelStatCard
                    tone="mint"
                    value={`${grades.length} Ujian`}
                    label="Nilai Ujian"
                    trendText="UH · UTS · UAS"
                    icon="ribbon-outline"
                    style={styles.statCardItemTablet}
                  />
                </View>
              ) : (
                <View style={styles.statCardsMobileSection}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={188}
                    decelerationRate="fast"
                    snapToAlignment="start"
                    style={styles.statCardsMobileStrip}
                    contentContainerStyle={styles.statCardsScrollMobile}
                  >
                    <PastelStatCard
                      tone="iceBlue"
                      value={`${schedules.length} Mapel`}
                      label="Jadwal Belajar"
                      trendText={selectedDay}
                      icon="time-outline"
                      style={styles.statCardItemMobile}
                    />
                    <PastelStatCard
                      tone="lavender"
                      value={`${assignments.length} Tugas`}
                      label="Tugas Aktif"
                      trendText="PR dan Tugas"
                      icon="document-text-outline"
                      style={styles.statCardItemMobile}
                    />
                    <PastelStatCard
                      tone="mint"
                      value={`${grades.length} Ujian`}
                      label="Nilai Ujian"
                      trendText="UH · UTS · UAS"
                      icon="ribbon-outline"
                      style={styles.statCardItemMobile}
                    />
                  </ScrollView>
                </View>
              )}
            </StaggerItem>

            <StaggerItem index={1} style={styles.tabContentContainer}>
              {/* Segmented Tab Navigation dengan Komponen Tabs sliding thumb */}
              <View style={styles.tabBarWrapper}>
                <Tabs
                  value={activeTab}
                  onValueChange={(val) => setActiveTab(val as AcademicTab)}
                  items={[
                    { value: "JADWAL", label: "Jadwal" },
                    {
                      value: "TUGAS",
                      label: "Tugas dan PR",
                      count: assignments.length > 0 ? assignments.length : undefined,
                    },
                    { value: "NILAI", label: "Nilai" },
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
                            const dayLabel = DAY_TITLE_MAP[day] || day;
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
                                accessibilityLabel={`Pilih jadwal hari ${dayLabel}`}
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
                                  Tidak ada jadwal kegiatan belajar mengajar
                                  tercatat di hari{" "}
                                  {DAY_TITLE_MAP[selectedDay] || selectedDay}.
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
                                ? `Guru: ${schedule.teacher_name} • Ruang: ${roomValue}`
                                : rawRoom
                                ? `Guru: ${schedule.teacher_name} • ${rawRoom}`
                                : `Guru: ${schedule.teacher_name}`;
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
                                    accessibilityLabel={`Jadwal: ${schedule.subject}, waktu ${schedule.start_time} sampai ${schedule.end_time}`}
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
                              label={day}
                              selected={selectedDay === day}
                              onPress={() => setSelectedDay(day)}
                              accessibilityLabel={`Pilih jadwal hari ${day}`}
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
                                Tidak ada jadwal kegiatan belajar mengajar
                                tercatat di hari {selectedDay}.
                              </Text>
                            </View>
                          ) : (
                            filteredSchedules.map((schedule, idx) => {
                              const rawRoom = (schedule.room || "").trim();
                              const roomValue = rawRoom
                                .replace(/^ruang\s*[:\-]?\s*/i, "")
                                .trim();
                              const roomSubtitle = roomValue
                                ? `Guru: ${schedule.teacher_name} • Ruang: ${roomValue}`
                                : rawRoom
                                ? `Guru: ${schedule.teacher_name} • ${rawRoom}`
                                : `Guru: ${schedule.teacher_name}`;
                              return (
                                <React.Fragment key={schedule.id}>
                                  {idx > 0 && <Separator />}
                                  <DarkIconRow
                                    icon="book-outline"
                                    title={schedule.subject}
                                    subtitle={roomSubtitle}
                                    rightPrimary={`${schedule.start_time} - ${schedule.end_time}`}
                                    rightSecondary="WIB"
                                    accessibilityLabel={`Jadwal: ${schedule.subject}, waktu ${schedule.start_time} sampai ${schedule.end_time}`}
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
                            Saat ini belum ada tugas atau pekerjaan rumah baru untuk
                            kelas anak Anda.
                          </Text>
                        </View>
                      ) : (
                        assignments.map((assignment, idx) => (
                          <React.Fragment key={assignment.id}>
                            {idx > 0 && <Separator />}
                            <DarkIconRow
                              icon="document-text-outline"
                              title={assignment.title}
                              subtitle={`${assignment.subject} • Oleh: ${
                                assignment.assigned_by_name || assignment.assigned_by
                              }${
                                assignment.description
                                  ? ` • ${assignment.description}`
                                  : ""
                              }`}
                              rightPrimary={formatTanggalId(assignment.due_date, {
                                shortMonth: true,
                              })}
                              rightSecondary="Tenggat"
                              rightSecondaryTone="warning"
                              accessibilityLabel={`Tugas: ${assignment.title}, tenggat ${formatTanggalId(
                                assignment.due_date,
                                { shortMonth: true }
                              )}`}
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
                            Nilai ujian (UH, UTS, UAS) dari guru mata pelajaran
                            belum dirilis.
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
                          className: activeStudent.class_name || "Kelas",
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
                              label: "A · Sangat Baik",
                              bg: bento.mint,
                              text: bento.mintText,
                            };
                          }
                          if (score >= 80) {
                            return {
                              label: "B · Baik",
                              bg: bento.iceBlue,
                              text: bento.iceBlueText,
                            };
                          }
                          if (score >= 70) {
                            return {
                              label: "C · Cukup",
                              bg: bento.butter,
                              text: bento.butterText,
                            };
                          }
                          return {
                            label: "D · Bimbingan",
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
                                    Rata-rata Nilai Ujian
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
                                  accessibilityLabel="Buka pratinjau dan unduh Rapor PDF"
                                >
                                  <Ionicons
                                    name="document-text-outline"
                                    size={16}
                                    color={bento.obsidianForeground}
                                  />
                                  <Text style={styles.reportPdfButtonText}>
                                    Rapor PDF
                                  </Text>
                                </SpringPressable>
                              </View>
                              <Text style={styles.gradeHeroMeta}>
                                Semester {latestMeta.semester} ·{" "}
                                {latestMeta.academic_year} · {reportRows.length}{" "}
                                Mapel · Bobot 40% UH · 30% UTS · 30% UAS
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
                                label="Rekap Rapor"
                                count={reportRows.length}
                                selected={gradeFilter === "REKAP"}
                                onPress={() => setGradeFilter("REKAP")}
                                accessibilityLabel="Rekap nilai per mata pelajaran"
                              />
                              <Chip
                                label="Ujian Harian (UH)"
                                count={uhCount}
                                selected={gradeFilter === "UH"}
                                onPress={() => setGradeFilter("UH")}
                                accessibilityLabel={`Nilai Ujian Harian, ${uhCount} nilai`}
                              />
                              <Chip
                                label="UTS"
                                count={utsCount}
                                selected={gradeFilter === "UTS"}
                                onPress={() => setGradeFilter("UTS")}
                                accessibilityLabel={`Nilai UTS, ${utsCount} nilai`}
                              />
                              <Chip
                                label="UAS"
                                count={uasCount}
                                selected={gradeFilter === "UAS"}
                                onPress={() => setGradeFilter("UAS")}
                                accessibilityLabel={`Nilai UAS, ${uasCount} nilai`}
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
                                        ? "Perlu Perhatian"
                                        : "Catatan Guru"}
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
                                  {spotlightRow.teacherName || "Guru Pengampu"}{" "}
                                  · Sem {spotlightRow.semester} (
                                  {spotlightRow.academicYear})
                                </Text>
                                <Text style={styles.gradeSpotlightNote}>
                                  {spotlightRow.latestNotes ||
                                    "Belum ada catatan tertulis dari guru pengampu."}
                                </Text>
                              </View>
                            )}

                            {/* Daftar Rekap per Mapel atau Rincian per Jenis Ujian */}
                            <View style={styles.gradeSectionHeaderRow}>
                              <Text style={styles.sectionHeading}>
                                {gradeFilter === "REKAP"
                                  ? "Rekap Ujian per Mata Pelajaran"
                                  : `Daftar Nilai ${ASSESSMENT_TYPE_LABELS[gradeFilter]}`}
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
                                              Sem {row.semester} (
                                              {row.academicYear}) ·{" "}
                                              {row.teacherName ||
                                                "Guru Pengampu"}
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
                                    Belum ada nilai{" "}
                                    {ASSESSMENT_TYPE_LABELS[gradeFilter]} yang
                                    dirilis untuk anak ini.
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
                                                "Guru Pengampu"}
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
    backgroundColor: bento.warmCanvas,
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
  statCardsRowTablet: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
  },
  statCardItemTablet: {
    flex: 1,
    minWidth: 0,
    minHeight: 108,
    padding: 16,
    alignSelf: "stretch",
  },
  statCardsMobileSection: {
    width: "100%",
  },
  statCardsMobileStrip: {
    marginHorizontal: -layout.mobilePaddingX,
    flexGrow: 0,
  },
  statCardsScrollMobile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: layout.mobilePaddingX,
    paddingVertical: spacing.xs,
  },
  statCardItemMobile: {
    width: 176,
    height: 164,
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
  desktopCardShadow: {},
  weekStripContainer: {
    position: "relative",
    alignSelf: "flex-start",
    backgroundColor: bento.surface,
    borderRadius: radius.xl,
    padding: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 2,
    borderColor: shadcn.border,
  },
  weekStripActivePill: {
    position: "absolute",
    top: 6,
    bottom: 6,
    left: 0,
    borderRadius: radius.md,
    backgroundColor: shadcn.primary,
  },
  weekStripButton: {
    zIndex: 1,
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  weekStripButtonActive: {
    backgroundColor: shadcn.primary,
  },
  weekStripText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  weekStripTextActive: {
    fontFamily: typography.family.bold,
    color: shadcn.primaryForeground,
  },
  scheduleTrayDesktop: {
    width: "100%",
    backgroundColor: bento.warmTray,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: bento.warmTrayBorder,
    padding: 12,
    gap: 8,
  },
  scheduleInnerCardDesktop: {
    backgroundColor: bento.surface,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: shadcn.border,
    paddingHorizontal: 12,
    paddingVertical: 2,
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
    fontSize: 11,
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
    fontSize: 11,
    fontFamily: typography.family.semibold,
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
