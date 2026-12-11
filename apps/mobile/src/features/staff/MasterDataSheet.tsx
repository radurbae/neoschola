import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DayOfWeek,
  type Class,
  type MasterTeacherSummary,
  type Schedule,
} from "@neoschola/shared";
import {
  Alert,
  Badge,
  Button,
  Chip,
  Input,
  Label,
  Separator,
  Sheet,
  SpringPressable,
  StateView,
  Tabs,
} from "../../components/ui";
import { useI18n } from "../../i18n";
import * as api from "../../lib/api";
import { downloadBinaryFile } from "../../lib/excelFile";
import { bento, radius, shadcn, spacing, typography } from "../../theme/tokens";

export interface MasterDataSheetProps {
  visible: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

type MasterTab = "CLASSES" | "TEACHERS" | "SCHEDULES";

const DAYS: DayOfWeek[] = [
  DayOfWeek.SENIN,
  DayOfWeek.SELASA,
  DayOfWeek.RABU,
  DayOfWeek.KAMIS,
  DayOfWeek.JUMAT,
  DayOfWeek.SABTU,
];

interface SessionCredential {
  role: string;
  name: string;
  email: string;
  phone?: string | null;
  temporary_password: string;
  context?: string;
}

export function MasterDataSheet({
  visible,
  onClose,
  onUpdated,
}: MasterDataSheetProps) {
  const { t } = useI18n();

  const dayLabel = (day: DayOfWeek): string => {
    switch (day) {
      case DayOfWeek.SELASA:
        return t("master.day.selasa");
      case DayOfWeek.RABU:
        return t("master.day.rabu");
      case DayOfWeek.KAMIS:
        return t("master.day.kamis");
      case DayOfWeek.JUMAT:
        return t("master.day.jumat");
      case DayOfWeek.SABTU:
        return t("master.day.sabtu");
      default:
        return t("master.day.senin");
    }
  };

  const [activeTab, setActiveTab] = useState<MasterTab>("CLASSES");
  const [confirmation, setConfirmation] = useState<
    | { kind: "reset"; teacher: MasterTeacherSummary }
    | { kind: "delete"; schedule: Schedule }
    | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);

  const [classes, setClasses] = useState<Class[]>([]);
  const [teachers, setTeachers] = useState<MasterTeacherSummary[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [sessionCredentials, setSessionCredentials] = useState<SessionCredential[]>(
    []
  );

  // Class form
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [className, setClassName] = useState("");
  const [gradeLevelStr, setGradeLevelStr] = useState("4");
  const [academicYear, setAcademicYear] = useState("2026/2027");
  const [homeroomTeacherId, setHomeroomTeacherId] = useState<string | null>(null);

  // Teacher form
  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPhone, setTeacherPhone] = useState("");

  // Schedule form
  const [schedClassId, setSchedClassId] = useState("");
  const [schedDay, setSchedDay] = useState<DayOfWeek>(DayOfWeek.SENIN);
  const [schedStart, setSchedStart] = useState("07:30");
  const [schedEnd, setSchedEnd] = useState("09:00");
  const [schedSubject, setSchedSubject] = useState("");
  const [schedTeacherId, setSchedTeacherId] = useState<string | null>(null);
  const [schedRoom, setSchedRoom] = useState("Ruang 4A");

  const loadMasterData = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    try {
      const [clsRes, tchRes, schRes] = await Promise.all([
        api.getClasses({ include_archived: true }),
        api.getTeachers(),
        api.getSchedule({ mine: true }),
      ]);
      const loadedClasses = clsRes.classes || [];
      const loadedTeachers = tchRes.teachers || [];
      setClasses(loadedClasses);
      setTeachers(loadedTeachers);
      setSchedules(schRes.schedules || []);

      const firstActiveClass = loadedClasses.find((c) => c.is_active !== false);
      if (firstActiveClass) {
        setSchedClassId((prev) => prev || firstActiveClass.id);
      }
      const firstActiveTeacher = loadedTeachers.find((t) => t.is_active);
      if (firstActiveTeacher) {
        setSchedTeacherId((prev) => prev || firstActiveTeacher.id);
      }
    } catch (err: any) {
      setErrorText(err?.message || t("master.error.load"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) { setConfirmation(null); return; }
    setErrorText(null);
    setInfoText(null);
    loadMasterData();
  }, [visible, loadMasterData]);

  const activeTeachers = teachers.filter((t) => t.is_active);
  const activeClasses = classes.filter((c) => c.is_active !== false);

  const handleSaveClass = async () => {
    setErrorText(null);
    setInfoText(null);
    const grade = parseInt(gradeLevelStr, 10);
    if (className.trim().length < 2) {
      setErrorText(t("master.class.error.name"));
      return;
    }
    if (!Number.isFinite(grade) || grade < 1 || grade > 12) {
      setErrorText(t("master.class.error.grade"));
      return;
    }
    if (academicYear.trim().length < 4) {
      setErrorText(t("master.class.error.year"));
      return;
    }

    setSubmitting(true);
    try {
      if (editingClassId) {
        await api.updateClass(editingClassId, {
          name: className.trim(),
          grade_level: grade,
          academic_year: academicYear.trim(),
          homeroom_teacher_id: homeroomTeacherId,
        });
        setInfoText(t("master.class.updated", { name: className.trim() }));
      } else {
        await api.createClass({
          name: className.trim(),
          grade_level: grade,
          academic_year: academicYear.trim(),
          homeroom_teacher_id: homeroomTeacherId,
        });
        setInfoText(t("master.class.created", { name: className.trim() }));
      }
      setEditingClassId(null);
      setClassName("");
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.class.error.save"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchiveClass = async (cls: Class) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      if (cls.is_active === false) {
        await api.updateClass(cls.id, { is_active: true });
        setInfoText(t("master.class.activated", { name: cls.name }));
      } else {
        await api.archiveClass(cls.id);
        setInfoText(t("master.class.archived", { name: cls.name }));
      }
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.class.error.archive"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTeacher = async () => {
    setErrorText(null);
    setInfoText(null);
    if (teacherName.trim().length < 2) {
      setErrorText(t("master.teacher.error.name"));
      return;
    }
    if (!teacherEmail.includes("@")) {
      setErrorText(t("master.teacher.error.email"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createTeacher({
        name: teacherName.trim(),
        email: teacherEmail.trim().toLowerCase(),
        phone: teacherPhone.trim() || null,
      });
      setSessionCredentials((prev) => [
        {
          role: t("master.teacher.role"),
          name: res.teacher.name,
          email: res.teacher.email,
          phone: res.teacher.phone,
          temporary_password: res.temporary_password,
          context: t("master.teacher.contextNew"),
        },
        ...prev,
      ]);
      setTeacherName("");
      setTeacherEmail("");
      setTeacherPhone("");
      setInfoText(t("master.teacher.created", { name: res.teacher.name }));
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.teacher.error.create"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetTeacherPassword = async (teacher: MasterTeacherSummary) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      const res = await api.resetTeacherPassword(teacher.id);
      setSessionCredentials((prev) => [
        {
          role: t("master.teacher.role"),
          name: res.teacher.name,
          email: res.teacher.email,
          phone: res.teacher.phone,
          temporary_password: res.temporary_password,
          context: t("master.teacher.contextReset"),
        },
        ...prev,
      ]);
      setInfoText(t("master.teacher.resetReady", { name: teacher.name }));
    } catch (err: any) {
      setErrorText(err?.message || t("master.teacher.error.reset"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleTeacherActive = async (teacher: MasterTeacherSummary) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      await api.updateTeacher(teacher.id, { is_active: !teacher.is_active });
      setInfoText(
        t(teacher.is_active ? "master.teacher.disabled" : "master.teacher.enabled", {
          name: teacher.name,
        })
      );
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.teacher.error.status"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTeacherCredentials = async () => {
    if (sessionCredentials.length === 0) return;
    setErrorText(null);
    try {
      const { bytes, filename } = await api.downloadCredentialsExportXlsx({
        title: t("master.cred.title"),
        credentials: sessionCredentials,
      });
      const res = downloadBinaryFile(bytes, filename);
      if (!res.ok) {
        setErrorText(res.message || t("master.error.webExcel"));
        return;
      }
      setInfoText(t("master.file.downloaded", { filename }));
    } catch (err: any) {
      setErrorText(err?.message || t("master.error.downloadXlsx"));
    }
  };

  const handleCreateSchedule = async () => {
    setErrorText(null);
    setInfoText(null);
    if (!schedClassId) {
      setErrorText(t("master.schedule.error.class"));
      return;
    }
    if (schedSubject.trim().length < 2) {
      setErrorText(t("master.schedule.error.subject"));
      return;
    }
    if (!schedRoom.trim()) {
      setErrorText(t("master.schedule.error.room"));
      return;
    }

    setSubmitting(true);
    try {
      await api.createSchedule({
        class_id: schedClassId,
        day_of_week: schedDay,
        start_time: schedStart.trim(),
        end_time: schedEnd.trim(),
        subject: schedSubject.trim(),
        teacher_id: schedTeacherId,
        room: schedRoom.trim(),
      });
      setSchedSubject("");
      setInfoText(t("master.schedule.created"));
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.schedule.error.create"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (sch: Schedule) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      await api.deleteSchedule(sch.id);
      setInfoText(t("master.schedule.deleted", { subject: sch.subject }));
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || t("master.schedule.error.delete"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => { if (!submitting) confirmation ? setConfirmation(null) : onClose(); }}
      title={
        confirmation
          ? confirmation.kind === "reset"
            ? t("master.confirm.resetTitle")
            : t("master.confirm.deleteTitle")
          : t("master.title")
      }
      variant="floating"
    >
      <View style={styles.body}>
        {confirmation ? (
          <View style={styles.section}>
            <Text style={styles.itemTitle}>
              {confirmation.kind === "reset"
                ? t("master.confirm.resetBody", {
                    name: confirmation.teacher.name,
                  })
                : t("master.confirm.deleteBody", {
                    class:
                      confirmation.schedule.class_name ||
                      confirmation.schedule.class_id,
                    subject: confirmation.schedule.subject,
                    day: dayLabel(confirmation.schedule.day_of_week),
                    start: confirmation.schedule.start_time,
                    end: confirmation.schedule.end_time,
                  })}
            </Text>
            <View style={styles.actionRow}>
              <Button title={t("common.cancel")} variant="outline" onPress={() => setConfirmation(null)} disabled={submitting} />
              <Button
                title={
                  confirmation.kind === "reset"
                    ? t("master.confirm.reset")
                    : t("master.confirm.delete")
                }
                variant={confirmation.kind === "reset" ? "default" : "destructive"}
                loading={submitting}
                onPress={() => {
                  const target = confirmation;
                  setConfirmation(null);
                  if (target.kind === "reset") void handleResetTeacherPassword(target.teacher);
                  else void handleDeleteSchedule(target.schedule);
                }}
              />
            </View>
          </View>
        ) : (<>
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as MasterTab)}
          items={[
            {
              value: "CLASSES",
              label: t("master.tab.classes"),
              count: activeClasses.length,
            },
            {
              value: "TEACHERS",
              label: t("master.tab.teachers"),
              count: activeTeachers.length,
            },
            {
              value: "SCHEDULES",
              label: t("master.tab.schedules"),
              count: schedules.length,
            },
          ]}
        />

        {Boolean(errorText) && (
          <Alert
            variant="destructive"
            title={t("master.alert.problem")}
            description={errorText!}
          />
        )}
        {Boolean(infoText) && (
          <Alert
            variant="info"
            title={t("master.alert.info")}
            description={infoText!}
          />
        )}

        {loading ? (
          <StateView type="loading" message={t("master.loading")} />
        ) : activeTab === "CLASSES" ? (
          <View style={styles.section}>
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>
                {editingClassId
                  ? t("master.class.editTitle")
                  : t("master.class.newTitle")}
              </Text>
              <Label required>{t("master.class.nameLabel")}</Label>
              <Input
                value={className}
                onChangeText={setClassName}
                placeholder={t("master.class.namePlaceholder")}
                accessibilityLabel={t("master.class.nameA11y")}
              />
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Label required>{t("master.class.gradeLabel")}</Label>
                  <Input
                    value={gradeLevelStr}
                    onChangeText={setGradeLevelStr}
                    keyboardType="numeric"
                    placeholder="5"
                    accessibilityLabel={t("master.class.gradeA11y")}
                  />
                </View>
                <View style={styles.col}>
                  <Label required>{t("master.class.yearLabel")}</Label>
                  <Input
                    value={academicYear}
                    onChangeText={setAcademicYear}
                    placeholder="2026/2027"
                    accessibilityLabel={t("master.class.yearA11y")}
                  />
                </View>
              </View>
              <Label>{t("master.class.homeroomLabel")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Chip
                  label={t("master.class.none")}
                  selected={homeroomTeacherId === null}
                  onPress={() => setHomeroomTeacherId(null)}
                />
                {activeTeachers.map((t) => (
                  <Chip
                    key={t.id}
                    label={t.name}
                    selected={homeroomTeacherId === t.id}
                    onPress={() => setHomeroomTeacherId(t.id)}
                  />
                ))}
              </ScrollView>
              <View style={styles.actionRow}>
                {editingClassId && (
                  <Button
                    title={t("master.class.cancelEdit")}
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      setEditingClassId(null);
                      setClassName("");
                    }}
                  />
                )}
                <Button
                  title={
                    editingClassId
                      ? t("master.class.save")
                      : t("master.class.create")
                  }
                  variant="default"
                  size="sm"
                  loading={submitting}
                  onPress={handleSaveClass}
                />
              </View>
            </View>

            <View style={styles.listCard}>
              {classes.map((cls, idx) => (
                <React.Fragment key={cls.id}>
                  {idx > 0 && <Separator />}
                  <View style={styles.itemRow}>
                    <View style={styles.itemTextCol}>
                      <View style={styles.itemTitleRow}>
                        <Text style={styles.itemTitle}>{cls.name}</Text>
                        <Badge
                          label={
                            cls.is_active === false
                              ? t("master.badge.archived")
                              : t("master.badge.active")
                          }
                          variant={cls.is_active === false ? "neutral" : "success"}
                        />
                      </View>
                      <Text style={styles.itemSub}>
                        {t("master.class.meta", {
                          grade: String(cls.grade_level),
                          year: cls.academic_year,
                          count: String(cls.student_count ?? 0),
                        })}
                      </Text>
                      <Text style={styles.itemSub}>
                        {t("master.class.homeroom", {
                          name: cls.homeroom_teacher_name || "-",
                        })}
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <SpringPressable
                        onPress={() => {
                          setEditingClassId(cls.id);
                          setClassName(cls.name);
                          setGradeLevelStr(String(cls.grade_level));
                          setAcademicYear(cls.academic_year);
                          setHomeroomTeacherId(cls.homeroom_teacher_id ?? null);
                        }}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t("master.class.editA11y", {
                          name: cls.name,
                        })}
                      >
                        <Text style={styles.miniBtnText}>
                          {t("master.action.edit")}
                        </Text>
                      </SpringPressable>
                      <SpringPressable
                        onPress={() => handleToggleArchiveClass(cls)}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={
                          cls.is_active === false
                            ? t("master.class.activateA11y", { name: cls.name })
                            : t("master.class.archiveA11y", { name: cls.name })
                        }
                      >
                        <Text style={styles.miniBtnText}>
                          {cls.is_active === false
                            ? t("master.action.activate")
                            : t("master.action.archive")}
                        </Text>
                      </SpringPressable>
                    </View>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </View>
        ) : activeTab === "TEACHERS" ? (
          <View style={styles.section}>
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>{t("master.teacher.newTitle")}</Text>
              <Label required>{t("master.teacher.nameLabel")}</Label>
              <Input
                value={teacherName}
                onChangeText={setTeacherName}
                placeholder={t("master.teacher.namePlaceholder")}
                accessibilityLabel={t("master.teacher.nameA11y")}
              />
              <Label required>{t("master.teacher.emailLabel")}</Label>
              <Input
                value={teacherEmail}
                onChangeText={setTeacherEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="rina.guru@neoschola.id"
                accessibilityLabel={t("master.teacher.emailA11y")}
              />
              <Label>{t("master.teacher.phoneLabel")}</Label>
              <Input
                value={teacherPhone}
                onChangeText={setTeacherPhone}
                placeholder="0812..."
                accessibilityLabel={t("master.teacher.phoneA11y")}
              />
              <Button
                title={t("master.teacher.create")}
                variant="default"
                size="sm"
                loading={submitting}
                onPress={handleCreateTeacher}
              />
            </View>

            {sessionCredentials.length > 0 && (
              <View style={styles.credBox}>
                <View style={styles.credHeaderRow}>
                  <Text style={styles.credTitle}>
                    {t("master.cred.heading", {
                      count: String(sessionCredentials.length),
                    })}
                  </Text>
                  <Button
                    title={t("master.cred.download")}
                    variant="default"
                    size="sm"
                    onPress={handleDownloadTeacherCredentials}
                    leftIcon={
                      <Ionicons
                        name="download-outline"
                        size={15}
                        color={shadcn.primaryForeground}
                      />
                    }
                  />
                </View>
                {sessionCredentials.map((c, idx) => (
                  <Text key={`${c.email}-${idx}`} style={styles.credLine}>
                    {t("master.cred.line", {
                      name: c.name,
                      email: c.email,
                      password: c.temporary_password,
                    })}
                  </Text>
                ))}
              </View>
            )}

            <View style={styles.listCard}>
              {teachers.map((teacher, idx) => (
                <React.Fragment key={teacher.id}>
                  {idx > 0 && <Separator />}
                  <View style={styles.itemRow}>
                    <View style={styles.itemTextCol}>
                      <View style={styles.itemTitleRow}>
                        <Text style={styles.itemTitle}>{teacher.name}</Text>
                        <Badge
                          label={
                            teacher.is_active
                              ? t("master.badge.active")
                              : t("master.badge.inactive")
                          }
                          variant={teacher.is_active ? "success" : "neutral"}
                        />
                      </View>
                      <Text style={styles.itemSub}>{teacher.email}</Text>
                      <Text style={styles.itemSub}>
                        {t("master.teacher.meta", {
                          classes: teacher.homeroom_classes.join(", ") || "-",
                          count: String(teacher.schedule_count),
                        })}
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <SpringPressable
                        onPress={() =>
                          setConfirmation({ kind: "reset", teacher })
                        }
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t("master.teacher.resetA11y", {
                          name: teacher.name,
                        })}
                      >
                        <Text style={styles.miniBtnText}>
                          {t("master.action.reset")}
                        </Text>
                      </SpringPressable>
                      <SpringPressable
                        onPress={() => handleToggleTeacherActive(teacher)}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={
                          teacher.is_active
                            ? t("master.teacher.disableA11y", {
                                name: teacher.name,
                              })
                            : t("master.teacher.enableA11y", {
                                name: teacher.name,
                              })
                        }
                      >
                        <Text style={styles.miniBtnText}>
                          {teacher.is_active
                            ? t("master.action.disable")
                            : t("master.action.activate")}
                        </Text>
                      </SpringPressable>
                    </View>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>
                {t("master.schedule.newTitle")}
              </Text>
              <Label required>{t("master.schedule.classLabel")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {activeClasses.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={schedClassId === c.id}
                    onPress={() => setSchedClassId(c.id)}
                  />
                ))}
              </ScrollView>

              <Label required>{t("master.schedule.dayLabel")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {DAYS.map((d) => (
                  <Chip
                    key={d}
                    label={dayLabel(d)}
                    selected={schedDay === d}
                    onPress={() => setSchedDay(d)}
                  />
                ))}
              </ScrollView>

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Label required>{t("master.schedule.startLabel")}</Label>
                  <Input
                    value={schedStart}
                    onChangeText={setSchedStart}
                    placeholder="07:30"
                    accessibilityLabel={t("master.schedule.startA11y")}
                  />
                </View>
                <View style={styles.col}>
                  <Label required>{t("master.schedule.endLabel")}</Label>
                  <Input
                    value={schedEnd}
                    onChangeText={setSchedEnd}
                    placeholder="09:00"
                    accessibilityLabel={t("master.schedule.endA11y")}
                  />
                </View>
              </View>

              <Label required>{t("master.schedule.subjectLabel")}</Label>
              <Input
                value={schedSubject}
                onChangeText={setSchedSubject}
                placeholder={t("master.schedule.subjectPlaceholder")}
                accessibilityLabel={t("master.schedule.subjectA11y")}
              />

              <Label required>{t("master.schedule.teacherLabel")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {activeTeachers.map((t) => (
                  <Chip
                    key={t.id}
                    label={t.name}
                    selected={schedTeacherId === t.id}
                    onPress={() => setSchedTeacherId(t.id)}
                  />
                ))}
              </ScrollView>

              <Label required>{t("master.schedule.roomLabel")}</Label>
              <Input
                value={schedRoom}
                onChangeText={setSchedRoom}
                placeholder="Ruang 4A"
                accessibilityLabel={t("master.schedule.roomA11y")}
              />

              <Button
                title={t("master.schedule.create")}
                variant="default"
                size="sm"
                loading={submitting}
                onPress={handleCreateSchedule}
              />
            </View>

            <View style={styles.listCard}>
              {schedules.map((sch, idx) => (
                <React.Fragment key={sch.id}>
                  {idx > 0 && <Separator />}
                  <View style={styles.itemRow}>
                    <View style={styles.itemTextCol}>
                      <Text style={styles.itemTitle}>
                        {sch.class_name || sch.class_id} · {sch.subject}
                      </Text>
                      <Text style={styles.itemSub}>
                        {t("master.schedule.meta", {
                          day: dayLabel(sch.day_of_week),
                          start: sch.start_time,
                          end: sch.end_time,
                          room: sch.room,
                        })}
                      </Text>
                      <Text style={styles.itemSub}>
                        {t("master.schedule.teacher", {
                          name: sch.teacher_name,
                        })}
                      </Text>
                    </View>
                    <SpringPressable
                      onPress={() => setConfirmation({ kind: "delete", schedule: sch })}
                      style={styles.miniBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t("master.schedule.deleteA11y", {
                        subject: sch.subject,
                      })}
                    >
                      <Text style={styles.miniBtnDanger}>
                        {t("master.action.delete")}
                      </Text>
                    </SpringPressable>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </View>
        )}
        </>)}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  formCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  formTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    marginBottom: 2,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  col: {
    flex: 1,
    gap: 2,
  },
  chipRow: {
    flexDirection: "row",
    gap: spacing.xs,
    paddingVertical: 2,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  listCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.card,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  itemTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  itemSub: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  itemActions: {
    flexDirection: "column",
    gap: spacing.xs,
  },
  miniBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
  },
  miniBtnText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  miniBtnDanger: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.status.danger.text,
  },
  credBox: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.status.warning.border,
    backgroundColor: shadcn.status.warning.bg,
    padding: spacing.sm,
    gap: 4,
  },
  credHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  credTitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: shadcn.status.warning.text,
  },
  credLine: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
});
