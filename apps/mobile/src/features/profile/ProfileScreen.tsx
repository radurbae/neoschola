import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Role } from "@neoschola/shared";
import {
  Screen,
  Alert,
  Avatar,
  Badge,
  Button,
  DarkIconRow,
  Input,
  Label,
  Separator,
  Sheet,
  SpringPressable,
  StaggerItem,
  headingAria,
} from "../../components/ui";
import * as api from "../../lib/api";
import { downloadBinaryFile } from "../../lib/excelFile";
import { useAuth } from "../../store/auth";
import { MasterDataSheet } from "../staff/MasterDataSheet";
import {
  getActiveVariantConfig,
} from "../../config/appVariant";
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

function formatWibShortDate(dateStr: string): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;
  const wib = new Date(parsed.getTime() + 7 * 3600000);
  return `${wib.getUTCDate()} ${BULAN_PENDEK_ID[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
}

export function ProfileScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const isWideDesktop = width >= 1040;
  const {
    user,
    school,
    setSchool,
    students,
    activeStudentId,
    setActiveStudentId,
    logout,
    unreadNotificationCount,
  } = useAuth();

  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutSheetVisible, setLogoutSheetVisible] = useState(false);
  const [appInfoSheetVisible, setAppInfoSheetVisible] = useState(false);
  const [childSelectedNote, setChildSelectedNote] = useState<string | null>(
    null
  );

  // Ubah Kata Sandi
  const [passwordSheetVisible, setPasswordSheetVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Pengaturan Sekolah (Khusus Admin TU)
  const [schoolSheetVisible, setSchoolSheetVisible] = useState(false);
  const [schoolNameInput, setSchoolNameInput] = useState(school.school_name);
  const [bankNameInput, setBankNameInput] = useState(school.bank_name);
  const [bankAccountNoInput, setBankAccountNoInput] = useState(
    school.bank_account_no
  );
  const [bankAccountHolderInput, setBankAccountHolderInput] = useState(
    school.bank_account_holder
  );
  const [receiptFooterInput, setReceiptFooterInput] = useState(
    school.receipt_footer_note
  );
  const [schoolSubmitting, setSchoolSubmitting] = useState(false);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const [schoolSuccess, setSchoolSuccess] = useState<string | null>(null);
  const [masterSheetVisible, setMasterSheetVisible] = useState(false);
  const [exportingSchool, setExportingSchool] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const handleSchoolExport = async () => {
    setExportingSchool(true);
    setExportMessage(null);
    try {
      const { bytes, filename } = await api.downloadSchoolExport();
      const result = downloadBinaryFile(bytes, filename, "application/zip");
      setExportMessage(result.ok ? `File ${filename} berhasil diunduh.` : result.message || "Unduhan tersedia melalui browser Web.");
    } catch (error: any) {
      setExportMessage(error?.message || "Gagal mengunduh data sekolah.");
    } finally {
      setExportingSchool(false);
    }
  };

  const openSchoolSheet = () => {
    setSchoolNameInput(school.school_name);
    setBankNameInput(school.bank_name);
    setBankAccountNoInput(school.bank_account_no);
    setBankAccountHolderInput(school.bank_account_holder);
    setReceiptFooterInput(school.receipt_footer_note);
    setSchoolError(null);
    setSchoolSuccess(null);
    setSchoolSheetVisible(true);
  };

  const handleSubmitPasswordChange = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword || !newPassword) {
      setPasswordError("Kata sandi saat ini dan kata sandi baru wajib diisi.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }
    setPasswordSubmitting(true);
    try {
      const res = await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPasswordSuccess(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordError(err?.message || "Gagal memperbarui kata sandi.");
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleSubmitSchoolConfig = async () => {
    setSchoolError(null);
    setSchoolSuccess(null);
    setSchoolSubmitting(true);
    try {
      const res = await api.updateSchoolConfig({
        school_name: schoolNameInput.trim(),
        school_subtitle: school.school_subtitle ?? null,
        bank_name: bankNameInput.trim(),
        bank_account_no: bankAccountNoInput.trim(),
        bank_account_holder: bankAccountHolderInput.trim(),
        receipt_footer_note: receiptFooterInput.trim(),
      });
      setSchool(res.school);
      setSchoolSuccess("Profil sekolah & rekening tujuan berhasil disimpan.");
    } catch (err: any) {
      setSchoolError(err?.message || "Gagal menyimpan pengaturan sekolah.");
    } finally {
      setSchoolSubmitting(false);
    }
  };

  const variantConfig = getActiveVariantConfig();

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutSheetVisible(false);
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  };


  const getRoleName = (role?: string) => {
    switch (role) {
      case Role.GUARDIAN:
        return "Wali Murid";
      case Role.TEACHER:
        return "Guru / Wali Kelas";
      case Role.ADMIN:
        return "Admin Tata Usaha";
      default:
        return "Pengguna";
    }
  };

  const getRoleSummary = (role?: string) => {
    switch (role) {
      case Role.TEACHER:
        return "Mengelola presensi kelas, persetujuan izin siswa, nilai, jadwal, dan pesan wali murid.";
      case Role.ADMIN:
        return "Mengelola verifikasi pembayaran tagihan, pengumuman resmi sekolah, dan administrasi.";
      default:
        return "Terhubung langsung dengan perkembangan kehadiran, akademik, tagihan, dan wali kelas.";
    }
  };

  const staffQuickRoutes =
    user?.role === Role.ADMIN
      ? [
          {
            label: "Ringkasan Staf",
            subtitle: "Pantau operasional harian sekolah",
            icon: "grid-outline" as const,
            route: "/(staff)",
          },
          {
            label: "Keuangan & Tagihan",
            subtitle: "Verifikasi pembayaran dan kuitansi",
            icon: "wallet-outline" as const,
            route: "/(staff)/keuangan",
          },
          {
            label: "Pengumuman Sekolah",
            subtitle: "Terbitkan pengumuman resmi",
            icon: "megaphone-outline" as const,
            route: "/(staff)/pengumuman",
          },
          {
            label: "Presensi & Izin",
            subtitle: "Pantau absensi dan layanan izin",
            icon: "calendar-outline" as const,
            route: "/(staff)/izin",
          },
        ]
      : [
          {
            label: "Ringkasan Staf",
            subtitle: "Pantau presensi dan tugas kelas",
            icon: "grid-outline" as const,
            route: "/(staff)",
          },
          {
            label: "Presensi Kelas",
            subtitle: "Catat kehadiran harian siswa",
            icon: "calendar-outline" as const,
            route: "/(staff)/presensi",
          },
          {
            label: "Persetujuan Izin",
            subtitle: "Tinjau permohonan izin dari wali",
            icon: "document-text-outline" as const,
            route: "/(staff)/izin",
          },
          {
            label: "Pesan Wali Murid",
            subtitle: "Balas percakapan orang tua",
            icon: "chatbubbles-outline" as const,
            route: "/(staff)/pesan",
          },
        ];

  const isGuardian = user?.role === Role.GUARDIAN;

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
      >
        <View style={[styles.contentWrapper, isTablet && styles.contentWrapperTablet]}>
        {/* Header Tenang */}
        <View style={styles.headerTopRow}>
          <View style={styles.headerLeftGroup}>
            <View style={styles.headerTitleCol}>
              <Text
                {...headingAria(1)}
                style={styles.headerTitle}
                numberOfLines={1}
              >
                Profil
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Identitas akun dan layanan sekolah
              </Text>
            </View>
          </View>
        </View>

        <StaggerItem index={0}>
          <View
            style={[
              styles.profileCard,
              isTablet && styles.profileCardTablet,
              isTablet && styles.desktopCardShadow,
            ]}
          >
            <View
              style={[
                styles.profileIdentitySide,
                isTablet && styles.profileIdentitySideTablet,
              ]}
            >
              <Avatar name={user?.name || "Pengguna"} size="lg" />
              <View style={styles.profileInfoCol}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {user?.name || "Nama Pengguna"}
                </Text>
                <Text style={styles.profileEmail} numberOfLines={1}>
                  {user?.email || "email@sekolah.id"}
                </Text>
                <View style={styles.roleBadgeRow}>
                  <Badge label={getRoleName(user?.role)} variant="default" />
                </View>
              </View>
            </View>

            {isTablet ? (
              <View style={styles.profileDividerVertical} />
            ) : (
              <Separator style={styles.profileDividerHorizontal} />
            )}

            <View
              style={[
                styles.profileMetaGroup,
                isTablet && styles.profileMetaGroupTablet,
              ]}
            >
              <View style={styles.profileMetaItem}>
                <View style={styles.metaIconBox}>
                  <Ionicons
                    name="business-outline"
                    size={16}
                    color={shadcn.mutedForeground}
                  />
                </View>
                <View style={styles.metaTextCol}>
                  <Text style={styles.metaLabel}>Sekolah</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {school.school_name}
                  </Text>
                </View>
              </View>
              <View style={styles.profileMetaItem}>
                <View style={styles.metaIconBox}>
                  <Ionicons
                    name="call-outline"
                    size={16}
                    color={shadcn.mutedForeground}
                  />
                </View>
                <View style={styles.metaTextCol}>
                  <Text style={styles.metaLabel}>Telepon</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {user?.phone || "-"}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </StaggerItem>

        <StaggerItem index={1}>
          <View style={isWideDesktop ? styles.twoColTablet : styles.oneColStack}>
            {/* Kolom Kiri: Anak Terhubung (Wali) atau Peran & Tautan Cepat (Staf) */}
            <View style={[styles.sectionColumn, isWideDesktop && styles.colLeft]}>
              {isGuardian ? (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      Anak Terhubung
                    </Text>
                    <Text style={styles.sectionSubheading}>
                      {students.length > 1
                        ? "Ketuk untuk memilih anak aktif"
                        : `${students.length} siswa terhubung`}
                    </Text>
                  </View>

                  {Boolean(childSelectedNote) && (
                    <View style={styles.childFeedbackPill}>
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={bento.mintText}
                      />
                      <Text style={styles.childFeedbackText}>
                        {childSelectedNote}
                      </Text>
                    </View>
                  )}

                  <View
                    style={[
                      styles.listCard,
                      isTablet && styles.desktopCardShadow,
                    ]}
                  >
                    {students.length === 0 ? (
                      <View style={styles.emptyInlineRow}>
                        <Text style={styles.emptyInlineText}>
                          Belum ada data anak yang terhubung. Hubungi Tata Usaha
                          jika data anak Anda belum muncul.
                        </Text>
                      </View>
                    ) : (
                      students.map((student, index) => {
                        const isActive = student.id === activeStudentId;
                        return (
                          <React.Fragment key={student.id}>
                            {index > 0 && <Separator />}
                            <SpringPressable
                              onPress={() => {
                                setActiveStudentId(student.id);
                                setChildSelectedNote(
                                  `${student.nickname || student.full_name} dipilih sebagai anak aktif`
                                );
                              }}
                              style={styles.childSelectRow}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isActive }}
                              accessibilityLabel={`Pilih ${student.full_name}, ${
                                student.class_name || "Siswa"
                              }`}
                            >
                              <Avatar name={student.full_name} size="sm" />
                              <View style={styles.childSelectInfo}>
                                <Text
                                  style={styles.childSelectName}
                                  numberOfLines={2}
                                >
                                  {student.full_name}
                                </Text>
                                <Text
                                  style={styles.childSelectMeta}
                                  numberOfLines={2}
                                >
                                  {student.class_name || "Peserta Didik"} · NIS{" "}
                                  {student.nis} · Lahir{" "}
                                  {formatWibShortDate(student.birth_date)}
                                </Text>
                              </View>
                              {isActive ? (
                                <View style={styles.activeChildBadge}>
                                  <Ionicons
                                    name="checkmark-circle"
                                    size={14}
                                    color={bento.obsidianForeground}
                                  />
                                  <Text style={styles.activeChildBadgeText}>
                                    Aktif
                                  </Text>
                                </View>
                              ) : (
                                <Text style={styles.selectHintText}>Pilih</Text>
                              )}
                            </SpringPressable>
                          </React.Fragment>
                        );
                      })
                    )}
                  </View>
                </View>
              ) : (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      Peran & Tautan Cepat
                    </Text>
                    <Text style={styles.sectionSubheading}>
                      {getRoleSummary(user?.role)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.listCard,
                      isTablet && styles.desktopCardShadow,
                    ]}
                  >
                    {staffQuickRoutes.map((item, idx) => (
                      <React.Fragment key={item.route}>
                        {idx > 0 && <Separator />}
                        <DarkIconRow
                          icon={item.icon}
                          title={item.label}
                          subtitle={item.subtitle}
                          onPress={() => router.push(item.route as any)}
                          accessibilityLabel={`Buka ${item.label}`}
                        />
                      </React.Fragment>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Kolom Kanan: Kelompok Aksi Terstruktur + Kontak Sekolah */}
            <View style={[styles.sectionColumn, isWideDesktop && styles.colRight]}>
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text {...headingAria(2)} style={styles.sectionHeading}>
                    Aksi & Pengaturan
                  </Text>
                  <Text style={styles.sectionSubheading}>
                    Notifikasi, informasi aplikasi, dan sesi akun
                  </Text>
                </View>

                <View
                  style={[
                    styles.listCard,
                    isTablet && styles.desktopCardShadow,
                  ]}
                >
                  <DarkIconRow
                    icon="notifications-outline"
                    title="Notifikasi"
                    subtitle={
                      unreadNotificationCount > 0
                        ? `${unreadNotificationCount} kabar belum dibaca`
                        : "Semua notifikasi sudah dibaca"
                    }
                    rightPrimary={
                      unreadNotificationCount > 0
                        ? `${unreadNotificationCount}`
                        : "Buka"
                    }
                    rightSecondary={
                      unreadNotificationCount > 0 ? "Baru" : "Terbaca"
                    }
                    rightSecondaryTone={
                      unreadNotificationCount > 0 ? "info" : "neutral"
                    }
                    onPress={() => router.push("/notifications")}
                    accessibilityLabel="Buka halaman notifikasi"
                  />
                  <Separator />
                  <DarkIconRow
                    icon="key-outline"
                    title="Ubah Kata Sandi"
                    subtitle="Perbarui kata sandi akun Anda secara berkala"
                    rightPrimary="Atur"
                    onPress={() => {
                      setPasswordError(null);
                      setPasswordSuccess(null);
                      setPasswordSheetVisible(true);
                    }}
                    accessibilityLabel="Buka formulir ubah kata sandi"
                  />
                  {user?.role === Role.ADMIN && (
                    <>
                      <Separator />
                      <DarkIconRow
                        icon="business-outline"
                        title="Pengaturan Sekolah & Rekening"
                        subtitle={`${school.school_name} · ${school.bank_name}`}
                        rightPrimary="Edit"
                        onPress={openSchoolSheet}
                        accessibilityLabel="Buka pengaturan profil sekolah dan rekening tujuan"
                      />
                      <Separator />
                      <DarkIconRow
                        icon="download-outline"
                        title="Ekspor Data Sekolah"
                        subtitle={exportMessage || "Unduh spreadsheet dan lampiran. Simpan dengan aman."}
                        rightPrimary={exportingSchool ? "Menyiapkan..." : "Unduh"}
                        onPress={() => { if (!exportingSchool) void handleSchoolExport(); }}
                        accessibilityLabel="Unduh seluruh data sekolah dan lampiran"
                      />
                      <Separator />
                      <DarkIconRow
                        icon="library-outline"
                        title="Master Data Kelas, Guru & Jadwal"
                        subtitle="Kelola rombel, akun guru, jadwal pelajaran & unduh kredensial"
                        rightPrimary="Kelola"
                        onPress={() => setMasterSheetVisible(true)}
                        accessibilityLabel="Buka pengelolaan master data kelas, guru, dan jadwal"
                      />
                    </>
                  )}
                  <Separator />
                  <DarkIconRow
                    icon="information-circle-outline"
                    title="Informasi Aplikasi"
                    subtitle={`${variantConfig.appName} · ${school.school_name}`}
                    rightPrimary="Lihat"
                    onPress={() => setAppInfoSheetVisible(true)}
                    accessibilityLabel="Lihat informasi aplikasi"
                  />
                  <Separator />
                  <SpringPressable
                    onPress={() => setLogoutSheetVisible(true)}
                    style={styles.logoutActionRow}
                    accessibilityRole="button"
                    accessibilityLabel="Keluar dari akun"
                  >
                    <View style={styles.logoutIconBox}>
                      <Ionicons
                        name="log-out-outline"
                        size={19}
                        color={shadcn.status.danger.text}
                      />
                    </View>
                    <View style={styles.logoutTextCol}>
                      <Text style={styles.logoutRowTitle}>Keluar</Text>
                      <Text style={styles.logoutRowSubtitle}>
                        Akhiri sesi akun saat ini di perangkat ini
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={shadcn.status.danger.text}
                    />
                  </SpringPressable>
                </View>
              </View>

              {/* Kontak Resmi Sekolah */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text {...headingAria(2)} style={styles.sectionHeading}>
                    Kontak Resmi Sekolah
                  </Text>
                  <Text style={styles.sectionSubheading}>
                    Jam layanan Senin - Jumat, 07.00 - 15.00 WIB
                  </Text>
                </View>

                <View
                  style={[
                    styles.listCard,
                    isTablet && styles.desktopCardShadow,
                  ]}
                >
                  <DarkIconRow
                    icon="call-outline"
                    title="Tata Usaha & Administrasi"
                    subtitle="Layanan surat & administrasi sekolah"
                    rightPrimary="(021) 765-4321"
                    rightSecondary="Aktif"
                    accessibilityLabel="Telepon Tata Usaha: (021) 765-4321"
                  />
                  <Separator />
                  <DarkIconRow
                    icon="medkit-outline"
                    title="UKS (Unit Kesehatan Sekolah)"
                    subtitle="Layanan kesehatan peserta didik"
                    rightPrimary="0812-3456-7890"
                    rightSecondary="Darurat"
                    rightSecondaryTone="danger"
                    accessibilityLabel="Telepon UKS: 0812-3456-7890"
                  />
                  <Separator />
                  <DarkIconRow
                    icon="shield-checkmark-outline"
                    title="Pos Satpam & Keamanan"
                    subtitle="Keamanan gerbang dan penjemputan"
                    rightPrimary="0813-9876-5432"
                    rightSecondary="24 Jam"
                    accessibilityLabel="Telepon Satpam: 0813-9876-5432"
                  />
                </View>
              </View>
            </View>
          </View>
        </StaggerItem>
        </View>
      </ScrollView>

      {/* Pop-up Card Informasi Aplikasi */}
      <Sheet
        visible={appInfoSheetVisible}
        onClose={() => setAppInfoSheetVisible(false)}
        title="Informasi Aplikasi"
        variant="floating"
      >
        <View style={styles.sheetBody}>
          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Aplikasi</Text>
              <Text style={styles.infoValue}>{variantConfig.appName}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Satuan Pendidikan</Text>
              <Text style={styles.infoValue}>{school.school_name}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Peran Akun</Text>
              <Text style={styles.infoValue}>{getRoleName(user?.role)}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Zona Waktu Layanan</Text>
              <Text style={styles.infoValue}>WIB (Asia/Jakarta)</Text>
            </View>
          </View>

          <Button
            title="Tutup"
            variant="outline"
            onPress={() => setAppInfoSheetVisible(false)}
            accessibilityLabel="Tutup informasi aplikasi"
          />
        </View>
      </Sheet>

      {/* Pop-up Card Ubah Kata Sandi */}
      <Sheet
        visible={passwordSheetVisible}
        onClose={() => setPasswordSheetVisible(false)}
        title="Ubah Kata Sandi"
        variant="floating"
      >
        <View style={styles.sheetBody}>
          {Boolean(passwordError) && (
            <Alert
              variant="destructive"
              title="Gagal Memperbarui"
              description={passwordError!}
            />
          )}
          {Boolean(passwordSuccess) && (
            <Alert
              variant="default"
              title="Berhasil"
              description={passwordSuccess!}
              icon={
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={shadcn.status.success.text}
                />
              }
            />
          )}
          <View style={styles.formField}>
            <Label required>Kata Sandi Saat Ini</Label>
            <Input
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder="Masukkan kata sandi saat ini"
              accessibilityLabel="Input kata sandi saat ini"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Kata Sandi Baru (min. 8 karakter)</Label>
            <Input
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="Minimal 8 karakter"
              accessibilityLabel="Input kata sandi baru"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Konfirmasi Kata Sandi Baru</Label>
            <Input
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Ulangi kata sandi baru"
              accessibilityLabel="Input konfirmasi kata sandi baru"
            />
          </View>
          <View style={styles.confirmActions}>
            <Button
              title="Simpan Kata Sandi Baru"
              variant="default"
              loading={passwordSubmitting}
              onPress={handleSubmitPasswordChange}
              accessibilityLabel="Simpan kata sandi baru"
            />
            <Button
              title="Tutup"
              variant="outline"
              disabled={passwordSubmitting}
              onPress={() => setPasswordSheetVisible(false)}
              accessibilityLabel="Tutup dialog ubah kata sandi"
            />
          </View>
        </View>
      </Sheet>

      {/* Pop-up Card Pengaturan Sekolah (Khusus Admin TU) */}
      <Sheet
        visible={schoolSheetVisible}
        onClose={() => setSchoolSheetVisible(false)}
        title="Pengaturan Sekolah & Rekening"
        variant="floating"
      >
        <View style={styles.sheetBody}>
          {Boolean(schoolError) && (
            <Alert
              variant="destructive"
              title="Kendala"
              description={schoolError!}
            />
          )}
          {Boolean(schoolSuccess) && (
            <Alert
              variant="default"
              title="Tersimpan"
              description={schoolSuccess!}
              icon={
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={shadcn.status.success.text}
                />
              }
            />
          )}
          <View style={styles.formField}>
            <Label required>Nama Satuan Pendidikan</Label>
            <Input
              value={schoolNameInput}
              onChangeText={setSchoolNameInput}
              placeholder="Contoh: SDIT Al-Hikmah"
              accessibilityLabel="Input nama sekolah"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Nama Bank Rekening SPP</Label>
            <Input
              value={bankNameInput}
              onChangeText={setBankNameInput}
              placeholder="Contoh: Bank BSI / Mandiri"
              accessibilityLabel="Input nama bank"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Nomor Rekening Tujuan</Label>
            <Input
              value={bankAccountNoInput}
              onChangeText={setBankAccountNoInput}
              placeholder="Contoh: 7123456789"
              accessibilityLabel="Input nomor rekening tujuan"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Atas Nama Rekening</Label>
            <Input
              value={bankAccountHolderInput}
              onChangeText={setBankAccountHolderInput}
              placeholder="Contoh: Yayasan / Bendahara Sekolah"
              accessibilityLabel="Input atas nama rekening"
            />
          </View>
          <View style={styles.formField}>
            <Label required>Catatan Keabsahan Kuitansi</Label>
            <Input
              value={receiptFooterInput}
              onChangeText={setReceiptFooterInput}
              placeholder="Catatan resmi pada bagian bawah kuitansi digital"
              accessibilityLabel="Input catatan keabsahan kuitansi"
            />
          </View>
          <View style={styles.confirmActions}>
            <Button
              title="Simpan Pengaturan Sekolah"
              variant="default"
              loading={schoolSubmitting}
              onPress={handleSubmitSchoolConfig}
              accessibilityLabel="Simpan pengaturan sekolah"
            />
            <Button
              title="Tutup"
              variant="outline"
              disabled={schoolSubmitting}
              onPress={() => setSchoolSheetVisible(false)}
              accessibilityLabel="Tutup pengaturan sekolah"
            />
          </View>
        </View>
      </Sheet>

      {/* Pop-up Card Konfirmasi Keluar */}
      <Sheet
        visible={logoutSheetVisible}
        onClose={() => setLogoutSheetVisible(false)}
        title="Konfirmasi Keluar"
        variant="floating"
      >
        <View style={styles.sheetBody}>
          <Text style={styles.confirmText}>
            Anda akan keluar dari akun {user?.name || "saat ini"}. Sesi login di
            perangkat ini akan diakhiri dan Anda perlu masuk kembali untuk
            mengakses data sekolah.
          </Text>
          <View style={styles.confirmActions}>
            <Button
              title="Ya, Keluar Akun"
              variant="destructive"
              loading={loggingOut}
              onPress={handleConfirmLogout}
              leftIcon={
                <Ionicons
                  name="log-out-outline"
                  size={18}
                  color={shadcn.destructiveForeground}
                />
              }
              accessibilityLabel="Konfirmasi keluar dari akun"
            />
            <Button
              title="Batal"
              variant="outline"
              disabled={loggingOut}
              onPress={() => setLogoutSheetVisible(false)}
              accessibilityLabel="Batal keluar akun"
            />
          </View>
        </View>
      </Sheet>

      {user?.role === Role.ADMIN && (
        <MasterDataSheet
          visible={masterSheetVisible}
          onClose={() => setMasterSheetVisible(false)}
        />
      )}
    </Screen>
  );
}

export default ProfileScreen;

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
  },
  contentWrapper: {
    width: "100%",
    gap: layout.bentoGap,
  },
  contentWrapperTablet: {
    maxWidth: 960,
    alignSelf: "center",
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: 4,
  },
  headerLeftGroup: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: typography.size.xxl,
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
  profileCard: {
    backgroundColor: bento.surface,
    borderWidth: 1,
    borderColor: shadcn.border,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    overflow: "hidden",
  },
  profileCardTablet: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xl,
  },
  profileIdentitySide: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  profileIdentitySideTablet: {
    flex: 1.15,
    minWidth: 0,
  },
  profileInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  profileName: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  profileEmail: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    marginTop: 2,
  },
  roleBadgeRow: {
    marginTop: spacing.xs,
    alignSelf: "flex-start",
  },
  profileDividerHorizontal: {
    marginVertical: spacing.lg,
  },
  profileDividerVertical: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: shadcn.border,
  },
  profileMetaGroup: {
    gap: spacing.md,
  },
  profileMetaGroupTablet: {
    flex: 0.9,
    minWidth: 0,
  },
  profileMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minWidth: 0,
  },
  metaIconBox: {
    width: 34,
    height: 34,
    borderRadius: radius.lg,
    backgroundColor: shadcn.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  metaTextCol: {
    flex: 1,
    minWidth: 0,
  },
  metaLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    marginBottom: 1,
  },
  metaValue: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  twoColTablet: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.lg,
  },
  oneColStack: {
    gap: spacing.lg,
  },
  colLeft: {
    flex: 1.15,
    minWidth: 0,
  },
  colRight: {
    flex: 0.9,
    minWidth: 0,
  },
  sectionColumn: {
    gap: spacing.lg,
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    gap: 2,
  },
  sectionHeading: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  sectionSubheading: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  childFeedbackPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: bento.mint,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  childFeedbackText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.mintText,
    flex: 1,
  },
  listCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    overflow: "hidden",
    minWidth: 0,
  },
  desktopCardShadow: {
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)",
        } as any)
      : {}),
  },
  childSelectRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight + 16,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  childSelectInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  childSelectName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  childSelectMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    fontVariant: ["tabular-nums"],
  },
  activeChildBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: bento.obsidian,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  activeChildBadgeText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  selectHintText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  logoutActionRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight + 14,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  logoutIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    backgroundColor: shadcn.status.danger.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  logoutRowTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.status.danger.text,
  },
  logoutRowSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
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
  sheetBody: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  infoBox: {
    backgroundColor: bento.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.md,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  rowSeparator: {
    marginVertical: spacing.xs,
  },
  infoLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  infoValue: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  confirmText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
    lineHeight: typography.lineHeight.sm + 2,
  },
  confirmActions: {
    gap: spacing.sm,
  },
  formField: {
    gap: spacing.xs,
  },
});
