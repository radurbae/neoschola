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
  ShakeView,
} from "../src/components/ui";
import { NeoScholaLogo } from "../src/components/NeoScholaLogo";
import { LanguagePill } from "../src/components/LanguageSwitcher";
import { useAuth } from "../src/store/auth";
import {   getVariantSubtitle, useI18n } from "../src/i18n";
import type { MessageKey } from "../src/i18n";
import {
  getActiveVariantConfig,
  isRoleAllowedInCurrentVariant,
} from "../src/config/appVariant";
import {
  bento,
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
  roleTitleKey: MessageKey;
  roleBadgeKey: MessageKey;
  email: string;
  descriptionKey: MessageKey;
}

const IS_DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE === "true";

const DEMO_ACCOUNTS: DemoAccount[] =
  process.env.EXPO_PUBLIC_DEMO_MODE === "true"
    ? [
      {
        role: Role.GUARDIAN,
        name: "Budi Santoso",
        roleTitleKey: "login.demo.budi.title",
        roleBadgeKey: "login.demo.badge.guardian",
        email: "wali.budi@neoschola.demo",
        descriptionKey: "login.demo.budi.desc",
      },
      {
        role: Role.GUARDIAN,
        name: "Siti Rahmawati",
        roleTitleKey: "login.demo.siti.title",
        roleBadgeKey: "login.demo.badge.guardian",
        email: "wali.siti@neoschola.demo",
        descriptionKey: "login.demo.siti.desc",
      },
      {
        role: Role.TEACHER,
        name: "Ibu Ani Wijayanti, S.Pd.",
        roleTitleKey: "login.demo.ani.title",
        roleBadgeKey: "login.demo.badge.homeroom",
        email: "guru.ani@neoschola.demo",
        descriptionKey: "login.demo.ani.desc",
      },
      {
        role: Role.TEACHER,
        name: "Pak Bambang Sudarsono, S.Pd.",
        roleTitleKey: "login.demo.bambang.title",
        roleBadgeKey: "login.demo.badge.subject",
        email: "guru.bambang@neoschola.demo",
        descriptionKey: "login.demo.bambang.desc",
      },
      {
        role: Role.ADMIN,
        name: "Pak Hendra Setiawan",
        roleTitleKey: "login.demo.hendra.title",
        roleBadgeKey: "login.demo.badge.admin",
        email: "admin.tu@neoschola.demo",
        descriptionKey: "login.demo.hendra.desc",
      },
    ]
  : [];

const EDITORIAL_POINT_ICONS = [
  {
    icon: "calendar-outline" as const,
    titleKey: "login.hero.point.attendance.title" as const,
    descKey: "login.hero.point.attendance.desc" as const,
  },
  {
    icon: "wallet-outline" as const,
    titleKey: "login.hero.point.finance.title" as const,
    descKey: "login.hero.point.finance.desc" as const,
  },
  {
    icon: "chatbubbles-outline" as const,
    titleKey: "login.hero.point.comms.title" as const,
    descKey: "login.hero.point.comms.desc" as const,
  },
];

const DEFAULT_DEMO_PASSWORD =
  process.env.EXPO_PUBLIC_DEMO_MODE === "true" ? "neoschola123" : "";

export default function LoginScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const { login, isLoading } = useAuth();
  const { t, language } = useI18n();
  const variantConfig = getActiveVariantConfig();
  const variantSubtitle = getVariantSubtitle(language, variantConfig.id);
  const visibleDemoAccounts = DEMO_ACCOUNTS.filter((account) =>
    isRoleAllowedInCurrentVariant(account.role)
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const handleLogin = async (loginEmail?: string, loginPassword?: string) => {
    const targetEmail = (loginEmail ?? email).trim();
    const targetPassword = loginPassword ?? password;

    if (!targetEmail) {
      setErrorMessage(t("login.error.emailRequired"));
      setShakeKey((key) => key + 1);
      return;
    }
    if (!targetPassword) {
      setErrorMessage(t("login.error.passwordRequired"));
      setShakeKey((key) => key + 1);
      return;
    }

    setErrorMessage(null);
    try {
      await login(targetEmail, targetPassword);
      router.replace("/");
    } catch (err: any) {
      const msg = err?.message || t("login.error.failed");
      setErrorMessage(msg);
      setShakeKey((key) => key + 1);
    }
  };

  const handleQuickLogin = (demoEmail: string) => {
    if (!IS_DEMO_MODE || !DEFAULT_DEMO_PASSWORD) return;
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
      <View style={styles.languageRow}>
        <LanguagePill />
      </View>

      {!isTablet && (
        <StaggerItem index={0}>
          <View style={styles.brandHeaderMobile}>
            <NeoScholaLogo size={52} variant="dark" />
            <Text
              {...headingAria(1)}
              style={styles.brandTitle}
            >
              {variantConfig.appName}
            </Text>
            <Text style={styles.brandSubtitle}>{variantSubtitle}</Text>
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
              {t("login.title")}
            </Text>
            <Text style={styles.formDescription}>
              {t("login.description")}
            </Text>
          </View>

          {Boolean(errorMessage) && (
            <ShakeView triggerKey={shakeKey}>
              <Alert
                variant="destructive"
                description={errorMessage!}
                style={styles.alertSpacing}
              />
            </ShakeView>
          )}

          <View style={styles.fieldGroup}>
            <Label required>{t("login.emailLabel")}</Label>
            <Input
              placeholder={t("login.emailPlaceholder")}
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
              accessibilityLabel={t("login.emailA11y")}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Label required>{t("login.passwordLabel")}</Label>
            <Input
              placeholder={t("login.passwordPlaceholder")}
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
                      ? t("login.hidePassword")
                      : t("login.showPassword")
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              }
              accessibilityLabel={t("login.passwordA11y")}
            />
          </View>

          <Button
            title={t("login.submit")}
            onPress={() => handleLogin()}
            loading={isLoading}
            variant="default"
            size="lg"
            style={styles.loginBtn}
            accessibilityLabel={t("login.submitA11y")}
          />
        </View>
      </StaggerItem>

      {/* Akun Demo 1-Tap */}
      {IS_DEMO_MODE && visibleDemoAccounts.length > 0 && (
        <StaggerItem index={isTablet ? 1 : 2} style={styles.demoSection}>
          <View style={styles.separatorRow}>
            <Separator style={styles.separatorFlex} />
            <Text style={styles.separatorText}>{t("login.demo.heading")}</Text>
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
                  accessibilityLabel={t("login.demo.a11y", {
                    name: account.name,
                    roleTitle: t(account.roleTitleKey),
                  })}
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
                      <Badge
                        label={t(account.roleBadgeKey)}
                        variant="outline"
                      />
                    </View>
                    <Text style={styles.demoDesc} numberOfLines={1}>
                      {t(account.descriptionKey)}
                    </Text>
                  </View>

                  <View style={styles.demoActionPill}>
                    <Text style={styles.demoActionText}>
                      {t("login.demo.action")}
                    </Text>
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
              paddingBottom: Platform.OS === "web" && !isTablet ? 160 : isTablet ? 40 : 28,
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
              {/* Panel Editorial Kiri: Obsidian */}
              <StaggerItem index={0} style={styles.editorialPanel}>
                <View style={styles.editorialTop}>
                  <View style={styles.editorialBrandRow}>
                    <NeoScholaLogo size={48} variant="light" />
                    <View style={styles.editorialBrandTextCol}>
                      <Text
                        {...headingAria(1)}
                        style={styles.editorialBrandTitle}
                      >
                        {variantConfig.appName}
                      </Text>
                      <Text style={styles.editorialBrandSubtitle}>
                        {variantSubtitle}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.editorialHeadline}>
                    {t("login.hero.headline")}
                  </Text>
                  <Text style={styles.editorialLead}>
                    {t("login.hero.lead")}
                  </Text>
                </View>

                <View style={styles.editorialPointsList}>
                  {EDITORIAL_POINT_ICONS.map((pt) => (
                    <View key={pt.titleKey} style={styles.editorialPointRow}>
                      <View style={styles.editorialPointIcon}>
                        <Ionicons
                          name={pt.icon}
                          size={18}
                          color={bento.obsidianForeground}
                        />
                      </View>
                      <View style={styles.editorialPointText}>
                        <Text style={styles.editorialPointTitle}>
                          {t(pt.titleKey)}
                        </Text>
                        <Text style={styles.editorialPointDesc}>
                          {t(pt.descKey)}
                        </Text>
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
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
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

  editorialBrandTextCol: {
    flex: 1,
    minWidth: 0,
  },
  editorialBrandTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  editorialBrandSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
    marginTop: 2,
  },
  editorialHeadline: {
    fontSize: 26,
    lineHeight: 34,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    letterSpacing: typography.tracking.tight,
    marginTop: spacing.xs,
  },
  editorialLead: {
    fontSize: typography.size.sm,
    lineHeight: 22,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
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
    borderRadius: radius.lg,
    backgroundColor: bento.obsidianHover,
    borderWidth: 1,
    borderColor: bento.obsidianBorder,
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
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  editorialPointDesc: {
    fontSize: typography.size.xs,
    lineHeight: 18,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  rightSplitCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  rightFormColumn: {
    gap: 20,
  },
  languageRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  brandHeaderMobile: {
    alignItems: "center",
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  brandTitle: {
    fontSize: typography.size.xxl,
    fontFamily: typography.family.bold,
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
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.xl,
    minWidth: 0,
    overflow: "hidden",
  },
  formHeader: {
    marginBottom: spacing.lg,
  },
  formTitle: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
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
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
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
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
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
    borderRadius: radius.lg,
    backgroundColor: bento.obsidian,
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
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
  },
  demoActionText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
  },
});
