import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Role } from "@neoschola/shared";
import {
  Screen,
  Button,
  Input,
  Label,
  Badge,
  Separator,
  Alert,
  SpringPressable,
  StaggerItem,
  headingAria,
} from "../src/components/ui";
import { useAuth } from "../src/store/auth";
import {
  getActiveVariantConfig,
  isRoleAllowedInCurrentVariant,
} from "../src/config/appVariant";
import {
  bento,
  palette,
  shadcn,
  breakpoints,
  layout,
  spacing,
  radius,
  typography,
  touchTarget,
} from "../src/theme/tokens";

interface DemoAccount {
  role: Role;
  name: string;
  roleTitle: string;
  roleBadge: string;
  email: string;
  description: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: Role.GUARDIAN,
    name: "Budi Santoso",
    roleTitle: "Wali Murid (2 Anak: Raka 4A dan Nadia 2B)",
    roleBadge: "Wali Murid",
    email: "wali.budi@neoschola.demo",
    description: "Memantau presensi, SPP, dan pengumuman untuk 2 siswa.",
  },
  {
    role: Role.GUARDIAN,
    name: "Siti Rahmawati",
    roleTitle: "Wali Murid (1 Anak: Dimas 4A)",
    roleBadge: "Wali Murid",
    email: "wali.siti@neoschola.demo",
    description: "Memantau presensi harian Dimas di kelas 4A.",
  },
  {
    role: Role.TEACHER,
    name: "Ibu Ani Wijayanti, S.Pd.",
    roleTitle: "Wali Kelas 4A",
    roleBadge: "Wali Kelas",
    email: "guru.ani@neoschola.demo",
    description: "Input presensi massal, review izin, dan buat pengumuman.",
  },
  {
    role: Role.TEACHER,
    name: "Pak Bambang Sudarsono, S.Pd.",
    roleTitle: "Guru Mapel PJOK (Kelas 4A & 2B)",
    roleBadge: "Guru Mapel",
    email: "guru.bambang@neoschola.demo",
    description: "Presensi per jam pelajaran PJOK lintas kelas 4A dan 2B.",
  },
  {
    role: Role.ADMIN,
    name: "Pak Hendra Setiawan",
    roleTitle: "Admin Tata Usaha",
    roleBadge: "Admin TU",
    email: "admin.tu@neoschola.demo",
    description: "Verifikasi pembayaran SPP dan kelola tagihan sekolah.",
  },
];

const EDITORIAL_POINTS = [
  {
    icon: "calendar-outline" as const,
    title: "Presensi & Izin Terpadu",
    desc: "Kehadiran harian dan persetujuan izin tercatat rapi dalam satu tempat.",
  },
  {
    icon: "wallet-outline" as const,
    title: "Tagihan & Kuitansi Jelas",
    desc: "Verifikasi pembayaran SPP dan penerbitan nomor kuitansi tanpa kertas.",
  },
  {
    icon: "chatbubbles-outline" as const,
    title: "Komunikasi Wali & Guru",
    desc: "Pesan langsung dan pengumuman resmi sekolah dengan jam layanan terstruktur.",
  },
];

const DEFAULT_DEMO_PASSWORD = "neoschola123";
const IS_DEMO_MODE =
  (typeof process !== "undefined" ? process.env?.EXPO_PUBLIC_DEMO_MODE : undefined) !==
  "false";

export default function LoginScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const { login, isLoading } = useAuth();
  const variantConfig = getActiveVariantConfig();
  const visibleDemoAccounts = DEMO_ACCOUNTS.filter((account) =>
    isRoleAllowedInCurrentVariant(account.role)
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async (loginEmail?: string, loginPassword?: string) => {
    const targetEmail = (loginEmail ?? email).trim();
    const targetPassword = loginPassword ?? password;

    if (!targetEmail) {
      setErrorMessage("Silakan masukkan alamat email Anda.");
      return;
    }
    if (!targetPassword) {
      setErrorMessage("Silakan masukkan kata sandi Anda.");
      return;
    }

    setErrorMessage(null);
    try {
      await login(targetEmail, targetPassword);
      router.replace("/");
    } catch (err: any) {
      const msg =
        err?.message ||
        "Gagal masuk ke sistem. Pastikan email dan kata sandi Anda benar.";
      setErrorMessage(msg);
    }
  };

  const handleQuickLogin = (demoEmail: string) => {
    if (!IS_DEMO_MODE) return;
    setEmail(demoEmail);
    setPassword(DEFAULT_DEMO_PASSWORD);
    handleLogin(demoEmail, DEFAULT_DEMO_PASSWORD);
  };

  const webNoOutline = Platform.select({
    web: { outlineStyle: "none" } as any,
    default: undefined,
  });

  const renderFormAndDemo = () => (
    <View style={styles.rightFormColumn}>
      {!isTablet && (
        <StaggerItem index={0}>
          <View style={styles.brandHeaderMobile}>
            <View style={styles.monogramBoxDark}>
              <Text style={styles.monogramTextLight}>NS</Text>
            </View>
            <Text
              {...headingAria(1)}
              style={styles.brandTitle}
            >
              {variantConfig.appName}
            </Text>
            <Text style={styles.brandSubtitle}>{variantConfig.subtitle}</Text>
          </View>
        </StaggerItem>
      )}

      {/* Form Masuk Utama */}
      <StaggerItem index={isTablet ? 0 : 1}>
        <View style={styles.formCard}>
          <View style={styles.formHeader}>
            <Text
              {...headingAria(2)}
              style={styles.formTitle}
            >
              Masuk ke Akun Anda
            </Text>
            <Text style={styles.formDescription}>
              Gunakan email terdaftar dan kata sandi untuk melanjutkan.
            </Text>
          </View>

          {Boolean(errorMessage) && (
            <Alert
              variant="destructive"
              description={errorMessage!}
              style={styles.alertSpacing}
            />
          )}

          <View style={styles.fieldGroup}>
            <Label required>Alamat Email</Label>
            <Input
              placeholder="nama@contoh.id"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errorMessage) setErrorMessage(null);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              inputStyle={webNoOutline}
              leftAddon={
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={shadcn.mutedForeground}
                />
              }
              accessibilityLabel="Kolom input alamat email"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Label required>Kata Sandi</Label>
            <Input
              placeholder="Masukkan kata sandi"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorMessage) setErrorMessage(null);
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={() => handleLogin()}
              inputStyle={webNoOutline}
              leftAddon={
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={shadcn.mutedForeground}
                />
              }
              rightAddon={
                <SpringPressable
                  style={styles.showPasswordBtn}
                  onPress={() => setShowPassword((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              }
              accessibilityLabel="Kolom input kata sandi"
            />
          </View>

          <Button
            title="Masuk Sekarang"
            onPress={() => handleLogin()}
            loading={isLoading}
            variant="default"
            size="lg"
            style={styles.loginBtn}
            accessibilityLabel="Tombol Masuk Sekarang"
          />
        </View>
      </StaggerItem>

      {/* Akun Demo 1-Tap */}
      {IS_DEMO_MODE && visibleDemoAccounts.length > 0 && (
        <StaggerItem index={isTablet ? 1 : 2} style={styles.demoSection}>
          <View style={styles.separatorRow}>
            <Separator style={styles.separatorFlex} />
            <Text style={styles.separatorText}>Akses Cepat Akun Demo (1-Tap)</Text>
            <Separator style={styles.separatorFlex} />
          </View>

          <View style={styles.demoListCard}>
            {visibleDemoAccounts.map((account, index) => (
              <React.Fragment key={account.email}>
                {index > 0 && <Separator />}
                <SpringPressable
                  onPress={() => handleQuickLogin(account.email)}
                  style={styles.demoRow}
                  accessibilityRole="button"
                  accessibilityLabel={`Masuk cepat sebagai ${account.name}, ${account.roleTitle}`}
                >
                  <View style={styles.demoIconBox}>
                    <Ionicons
                      name={
                        account.role === Role.ADMIN
                          ? "shield-checkmark-outline"
                          : account.role === Role.TEACHER
                          ? "school-outline"
                          : "person-outline"
                      }
                      size={18}
                      color={bento.obsidianForeground}
                    />
                  </View>

                  <View style={styles.demoTextCol}>
                    <View style={styles.demoNameRow}>
                      <Text style={styles.demoName} numberOfLines={1}>
                        {account.name}
                      </Text>
                      <Badge label={account.roleBadge} variant="outline" />
                    </View>
                    <Text style={styles.demoDesc} numberOfLines={1}>
                      {account.description}
                    </Text>
                  </View>

                  <View style={styles.demoActionPill}>
                    <Text style={styles.demoActionText}>Masuk</Text>
                  </View>
                </SpringPressable>
              </React.Fragment>
            ))}
          </View>
        </StaggerItem>
      )}
    </View>
  );

  return (
    <Screen scroll={false} headerShown={false} style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView
          role="main"
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: isTablet
                ? layout.tabletPaddingX
                : layout.mobilePaddingX,
              paddingVertical: isTablet ? 40 : 28,
            },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          decelerationRate="normal"
          bounces={true}
          keyboardShouldPersistTaps="handled"
        >
          {isTablet ? (
            <View style={styles.splitContainer}>
              {/* Panel Editorial Kiri: Classroom Teal Deep */}
              <StaggerItem index={0} style={styles.editorialPanel}>
                <View style={styles.editorialTop}>
                  <View style={styles.editorialBrandRow}>
                    <View style={styles.monogramBoxCream}>
                      <Text style={styles.monogramTextDark}>NS</Text>
                    </View>
                    <View style={styles.editorialBrandTextCol}>
                      <Text
                        {...headingAria(1)}
                        style={styles.editorialBrandTitle}
                      >
                        {variantConfig.appName}
                      </Text>
                      <Text style={styles.editorialBrandSubtitle}>
                        {variantConfig.subtitle}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.editorialHeadline}>
                    Administrasi sekolah dan kabar anak dalam satu ruang tenang.
                  </Text>
                  <Text style={styles.editorialLead}>
                    Dirancang agar guru, tata usaha, dan wali murid fokus pada keputusan penting harian tanpa formulir berlapis.
                  </Text>
                </View>

                <View style={styles.editorialPointsList}>
                  {EDITORIAL_POINTS.map((pt) => (
                    <View key={pt.title} style={styles.editorialPointRow}>
                      <View style={styles.editorialPointIcon}>
                        <Ionicons
                          name={pt.icon}
                          size={18}
                          color={bento.obsidianForeground}
                        />
                      </View>
                      <View style={styles.editorialPointText}>
                        <Text style={styles.editorialPointTitle}>{pt.title}</Text>
                        <Text style={styles.editorialPointDesc}>{pt.desc}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </StaggerItem>

              {/* Panel Kanan: Form & Quick Demo */}
              <View style={styles.rightSplitCol}>{renderFormAndDemo()}</View>
            </View>
          ) : (
            <View style={styles.mobileWrapper}>{renderFormAndDemo()}</View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: bento.surface,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: layout.scrollBottomPad,
  },
  mobileWrapper: {
    width: "100%",
    maxWidth: 460,
  },
  splitContainer: {
    width: "100%",
    maxWidth: 1020,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 28,
  },
  editorialPanel: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    backgroundColor: palette.tealDeep,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: palette.teal,
    borderBottomWidth: 4,
    padding: 32,
    justifyContent: "space-between",
    gap: 28,
  },
  editorialTop: {
    gap: 16,
  },
  editorialBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  monogramBoxCream: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: palette.tealWash,
    borderWidth: 2,
    borderColor: palette.tealBorder,
    borderBottomWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramTextDark: {
    color: palette.tealDeep,
    fontSize: typography.size.lg,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    letterSpacing: typography.tracking.snug,
  },
  editorialBrandTextCol: {
    flex: 1,
    minWidth: 0,
  },
  editorialBrandTitle: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    color: bento.obsidianForeground,
  },
  editorialBrandSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: palette.tealWash,
    marginTop: 2,
  },
  editorialHeadline: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.tight,
    marginTop: spacing.xs,
  },
  editorialLead: {
    fontSize: typography.size.sm,
    lineHeight: 22,
    fontFamily: typography.family.regular,
    color: palette.tealWash,
  },
  editorialPointsList: {
    gap: 14,
  },
  editorialPointRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  editorialPointIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: palette.teal,
    borderWidth: 2,
    borderColor: palette.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  editorialPointText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  editorialPointTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  editorialPointDesc: {
    fontSize: typography.size.xs,
    lineHeight: 18,
    fontFamily: typography.family.regular,
    color: palette.tealWash,
  },
  rightSplitCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  rightFormColumn: {
    gap: 20,
  },
  brandHeaderMobile: {
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  monogramBoxDark: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: palette.teal,
    borderWidth: 2,
    borderColor: palette.tealDeep,
    borderBottomWidth: 4,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  monogramTextLight: {
    color: bento.obsidianForeground,
    fontSize: typography.size.xl,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    letterSpacing: typography.tracking.snug,
  },
  brandTitle: {
    fontSize: typography.size.xxl,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.tight,
  },
  brandSubtitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  formCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: shadcn.border,
    borderBottomWidth: 4,
    padding: spacing.xl,
    minWidth: 0,
    overflow: "hidden",
  },
  formHeader: {
    marginBottom: spacing.lg,
  },
  formTitle: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.heavy,
    fontFamily: typography.family.display,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  formDescription: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 4,
  },
  alertSpacing: {
    marginBottom: spacing.md,
  },
  fieldGroup: {
    marginBottom: spacing.md,
  },
  showPasswordBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  loginBtn: {
    width: "100%",
    marginTop: spacing.sm,
  },
  demoSection: {
    gap: 14,
  },
  separatorRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.xs,
  },
  separatorFlex: {
    flex: 1,
  },
  separatorText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
    marginHorizontal: spacing.sm,
  },
  demoListCard: {
    backgroundColor: bento.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: shadcn.border,
    borderBottomWidth: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minWidth: 0,
    overflow: "hidden",
  },
  demoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  demoIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: palette.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  demoTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  demoNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  demoName: {
    flexShrink: 1,
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  demoDesc: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  demoActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: palette.tealWash,
    borderWidth: 1.5,
    borderColor: palette.teal,
  },
  demoActionText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.xs,
    color: palette.tealDeep,
  },
});
