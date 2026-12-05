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
      setErrorText(err?.message || "Gagal memuat master data sekolah.");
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
      setErrorText("Nama kelas minimal 2 karakter.");
      return;
    }
    if (!Number.isFinite(grade) || grade < 1 || grade > 12) {
      setErrorText("Tingkat kelas harus antara 1 sampai 12.");
      return;
    }
    if (academicYear.trim().length < 4) {
      setErrorText("Tahun ajaran wajib diisi.");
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
        setInfoText(`Kelas ${className.trim()} berhasil diperbarui.`);
      } else {
        await api.createClass({
          name: className.trim(),
          grade_level: grade,
          academic_year: academicYear.trim(),
          homeroom_teacher_id: homeroomTeacherId,
        });
        setInfoText(`Kelas ${className.trim()} berhasil ditambahkan.`);
      }
      setEditingClassId(null);
      setClassName("");
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal menyimpan data kelas.");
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
        setInfoText(`Kelas ${cls.name} diaktifkan kembali.`);
      } else {
        await api.archiveClass(cls.id);
        setInfoText(`Kelas ${cls.name} diarsipkan (riwayat tetap aman).`);
      }
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal mengubah status arsip kelas.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTeacher = async () => {
    setErrorText(null);
    setInfoText(null);
    if (teacherName.trim().length < 2) {
      setErrorText("Nama guru minimal 2 karakter.");
      return;
    }
    if (!teacherEmail.includes("@")) {
      setErrorText("Format email guru tidak valid.");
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
          role: "Guru",
          name: res.teacher.name,
          email: res.teacher.email,
          phone: res.teacher.phone,
          temporary_password: res.temporary_password,
          context: "Akun Guru Baru",
        },
        ...prev,
      ]);
      setTeacherName("");
      setTeacherEmail("");
      setTeacherPhone("");
      setInfoText(
        `Akun guru ${res.teacher.name} dibuat. Kata sandi sementara siap diunduh.`
      );
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal membuat akun guru.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetTeacherPassword = async (t: MasterTeacherSummary) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      const res = await api.resetTeacherPassword(t.id);
      setSessionCredentials((prev) => [
        {
          role: "Guru",
          name: res.teacher.name,
          email: res.teacher.email,
          phone: res.teacher.phone,
          temporary_password: res.temporary_password,
          context: "Atur ulang kata sandi",
        },
        ...prev,
      ]);
      setInfoText(
        `Kata sandi sementara siap diunduh untuk ${t.name} di daftar kredensial.`
      );
    } catch (err: any) {
      setErrorText(err?.message || "Gagal mengatur ulang kata sandi guru.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleTeacherActive = async (t: MasterTeacherSummary) => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      await api.updateTeacher(t.id, { is_active: !t.is_active });
      setInfoText(
        `Akun ${t.name} ${t.is_active ? "dinonaktifkan" : "diaktifkan kembali"}.`
      );
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal memperbarui status guru.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTeacherCredentials = async () => {
    if (sessionCredentials.length === 0) return;
    setErrorText(null);
    try {
      const { bytes, filename } = await api.downloadCredentialsExportXlsx({
        title: "Kredensial Guru",
        credentials: sessionCredentials,
      });
      const res = downloadBinaryFile(bytes, filename);
      if (!res.ok) {
        setErrorText(res.message || "Unduh Excel tersedia di versi browser Web.");
        return;
      }
      setInfoText(`File ${filename} berhasil diunduh.`);
    } catch (err: any) {
      setErrorText(err?.message || "Gagal mengunduh file kredensial Excel.");
    }
  };

  const handleCreateSchedule = async () => {
    setErrorText(null);
    setInfoText(null);
    if (!schedClassId) {
      setErrorText("Pilih kelas untuk jadwal pelajaran.");
      return;
    }
    if (schedSubject.trim().length < 2) {
      setErrorText("Mata pelajaran minimal 2 karakter.");
      return;
    }
    if (!schedRoom.trim()) {
      setErrorText("Ruangan wajib diisi.");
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
      setInfoText("Jadwal pelajaran berhasil ditambahkan.");
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal menambah jadwal pelajaran.");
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
      setInfoText(`Jadwal ${sch.subject} berhasil dihapus.`);
      await loadMasterData();
      onUpdated?.();
    } catch (err: any) {
      setErrorText(err?.message || "Gagal menghapus jadwal pelajaran.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => { if (!submitting) confirmation ? setConfirmation(null) : onClose(); }}
      title={confirmation ? (confirmation.kind === "reset" ? "Atur ulang kata sandi?" : "Hapus jadwal?") : "Master Data Kelas, Guru & Jadwal"}
      variant="floating"
    >
      <View style={styles.body}>
        {confirmation ? (
          <View style={styles.section}>
            <Text style={styles.itemTitle}>
              {confirmation.kind === "reset"
                ? `Atur ulang kata sandi ${confirmation.teacher.name}? Kata sandi lama tidak dapat digunakan setelah diatur ulang.`
                : `Hapus jadwal ${confirmation.schedule.class_name || confirmation.schedule.class_id} · ${confirmation.schedule.subject} · ${confirmation.schedule.day_of_week} · ${confirmation.schedule.start_time}-${confirmation.schedule.end_time} WIB?`}
            </Text>
            <View style={styles.actionRow}>
              <Button title="Batal" variant="outline" onPress={() => setConfirmation(null)} disabled={submitting} />
              <Button
                title={confirmation.kind === "reset" ? "Atur ulang kata sandi" : "Hapus jadwal"}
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
            { value: "CLASSES", label: "Kelas", count: activeClasses.length },
            { value: "TEACHERS", label: "Guru", count: activeTeachers.length },
            { value: "SCHEDULES", label: "Jadwal", count: schedules.length },
          ]}
        />

        {Boolean(errorText) && (
          <Alert variant="destructive" title="Kendala" description={errorText!} />
        )}
        {Boolean(infoText) && (
          <Alert variant="info" title="Info" description={infoText!} />
        )}

        {loading ? (
          <StateView type="loading" message="Memuat master data sekolah..." />
        ) : activeTab === "CLASSES" ? (
          <View style={styles.section}>
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>
                {editingClassId ? "Edit Kelas" : "Tambah Kelas Baru"}
              </Text>
              <Label required>Nama Kelas</Label>
              <Input
                value={className}
                onChangeText={setClassName}
                placeholder="Contoh: Kelas 5A"
                accessibilityLabel="Input nama kelas"
              />
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Label required>Tingkat (1-12)</Label>
                  <Input
                    value={gradeLevelStr}
                    onChangeText={setGradeLevelStr}
                    keyboardType="numeric"
                    placeholder="5"
                    accessibilityLabel="Input tingkat kelas"
                  />
                </View>
                <View style={styles.col}>
                  <Label required>Tahun Ajaran</Label>
                  <Input
                    value={academicYear}
                    onChangeText={setAcademicYear}
                    placeholder="2026/2027"
                    accessibilityLabel="Input tahun ajaran"
                  />
                </View>
              </View>
              <Label>Wali Kelas (Opsional)</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Chip
                  label="Belum Ditentukan"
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
                    title="Batal Edit"
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      setEditingClassId(null);
                      setClassName("");
                    }}
                  />
                )}
                <Button
                  title={editingClassId ? "Simpan Perubahan" : "Tambah Kelas"}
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
                          label={cls.is_active === false ? "Arsip" : "Aktif"}
                          variant={cls.is_active === false ? "neutral" : "success"}
                        />
                      </View>
                      <Text style={styles.itemSub}>
                        Tingkat {cls.grade_level} · {cls.academic_year} ·{" "}
                        {cls.student_count ?? 0} siswa
                      </Text>
                      <Text style={styles.itemSub}>
                        Wali Kelas: {cls.homeroom_teacher_name || "-"}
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
                        accessibilityLabel={`Edit kelas ${cls.name}`}
                      >
                        <Text style={styles.miniBtnText}>Edit</Text>
                      </SpringPressable>
                      <SpringPressable
                        onPress={() => handleToggleArchiveClass(cls)}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={
                          cls.is_active === false
                            ? `Aktifkan ${cls.name}`
                            : `Arsipkan ${cls.name}`
                        }
                      >
                        <Text style={styles.miniBtnText}>
                          {cls.is_active === false ? "Aktifkan" : "Arsipkan"}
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
              <Text style={styles.formTitle}>Tambah Akun Guru Baru</Text>
              <Label required>Nama Lengkap</Label>
              <Input
                value={teacherName}
                onChangeText={setTeacherName}
                placeholder="Contoh: Ibu Rina Kusuma"
                accessibilityLabel="Input nama lengkap guru"
              />
              <Label required>Email Login</Label>
              <Input
                value={teacherEmail}
                onChangeText={setTeacherEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="rina.guru@neoschola.id"
                accessibilityLabel="Input email login guru"
              />
              <Label>No HP (Opsional)</Label>
              <Input
                value={teacherPhone}
                onChangeText={setTeacherPhone}
                placeholder="0812..."
                accessibilityLabel="Input nomor hp guru"
              />
              <Button
                title="Buat Akun & Kata Sandi Sementara"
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
                    Kredensial Baru ({sessionCredentials.length})
                  </Text>
                  <Button
                    title="Unduh .xlsx"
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
                    {c.name} ({c.email}) → Kata sandi: {c.temporary_password}
                  </Text>
                ))}
              </View>
            )}

            <View style={styles.listCard}>
              {teachers.map((t, idx) => (
                <React.Fragment key={t.id}>
                  {idx > 0 && <Separator />}
                  <View style={styles.itemRow}>
                    <View style={styles.itemTextCol}>
                      <View style={styles.itemTitleRow}>
                        <Text style={styles.itemTitle}>{t.name}</Text>
                        <Badge
                          label={t.is_active ? "Aktif" : "Nonaktif"}
                          variant={t.is_active ? "success" : "neutral"}
                        />
                      </View>
                      <Text style={styles.itemSub}>{t.email}</Text>
                      <Text style={styles.itemSub}>
                        Wali: {t.homeroom_classes.join(", ") || "-"} ·{" "}
                        {t.schedule_count} sesi jadwal
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <SpringPressable
                        onPress={() => setConfirmation({ kind: "reset", teacher: t })}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Atur ulang kata sandi ${t.name}`}
                      >
                        <Text style={styles.miniBtnText}>Atur ulang kata sandi</Text>
                      </SpringPressable>
                      <SpringPressable
                        onPress={() => handleToggleTeacherActive(t)}
                        style={styles.miniBtn}
                        accessibilityRole="button"
                        accessibilityLabel={
                          t.is_active
                            ? `Nonaktifkan ${t.name}`
                            : `Aktifkan ${t.name}`
                        }
                      >
                        <Text style={styles.miniBtnText}>
                          {t.is_active ? "Nonaktifkan" : "Aktifkan"}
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
              <Text style={styles.formTitle}>Tambah Jadwal Pelajaran</Text>
              <Label required>Kelas</Label>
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

              <Label required>Hari</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {DAYS.map((d) => (
                  <Chip
                    key={d}
                    label={d}
                    selected={schedDay === d}
                    onPress={() => setSchedDay(d)}
                  />
                ))}
              </ScrollView>

              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Label required>Jam Mulai (HH:MM)</Label>
                  <Input
                    value={schedStart}
                    onChangeText={setSchedStart}
                    placeholder="07:30"
                    accessibilityLabel="Input jam mulai jadwal"
                  />
                </View>
                <View style={styles.col}>
                  <Label required>Jam Selesai (HH:MM)</Label>
                  <Input
                    value={schedEnd}
                    onChangeText={setSchedEnd}
                    placeholder="09:00"
                    accessibilityLabel="Input jam selesai jadwal"
                  />
                </View>
              </View>

              <Label required>Mata Pelajaran</Label>
              <Input
                value={schedSubject}
                onChangeText={setSchedSubject}
                placeholder="Contoh: Matematika"
                accessibilityLabel="Input mata pelajaran"
              />

              <Label required>Guru Pengajar</Label>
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

              <Label required>Ruangan</Label>
              <Input
                value={schedRoom}
                onChangeText={setSchedRoom}
                placeholder="Ruang 4A"
                accessibilityLabel="Input ruangan kelas"
              />

              <Button
                title="Tambah Jadwal"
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
                        {sch.day_of_week} · {sch.start_time}-{sch.end_time} WIB ·{" "}
                        {sch.room}
                      </Text>
                      <Text style={styles.itemSub}>Guru: {sch.teacher_name}</Text>
                    </View>
                    <SpringPressable
                      onPress={() => setConfirmation({ kind: "delete", schedule: sch })}
                      style={styles.miniBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Hapus jadwal ${sch.subject}`}
                    >
                      <Text style={styles.miniBtnDanger}>Hapus</Text>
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
