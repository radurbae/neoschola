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
import {
  formatShortDateWib,
  getLanguageLabel,
  useI18n,
} from "../../i18n";
import { LanguageOptions } from "../../components/LanguageSwitcher";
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

export function ProfileScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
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
  const [languageSheetVisible, setLanguageSheetVisible] = useState(false);
  const [languageNote, setLanguageNote] = useState<"id" | "en" | null>(null);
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
      setExportMessage(
        result.ok
          ? t("profile.export.done", { filename })
          : result.message || t("profile.export.webOnly")
      );
    } catch (error: any) {
      setExportMessage(error?.message || t("profile.export.error"));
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
      setPasswordError(t("profile.password.error.required"));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t("profile.password.error.min"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t("profile.password.error.mismatch"));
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
      setPasswordError(err?.message || t("profile.password.error.failed"));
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
      setSchoolSuccess(t("profile.school.saved"));
    } catch (err: any) {
      setSchoolError(err?.message || t("profile.school.error.save"));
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
        return t("roles.guardian");
      case Role.TEACHER:
        return t("roles.teacher");
      case Role.ADMIN:
        return t("roles.admin");
      default:
        return t("roles.unknown");
    }
  };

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
                {t("profile.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t("profile.subtitle")}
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
              <Avatar name={user?.name || t("roles.unknown")} size="lg" />
              <View style={styles.profileInfoCol}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {user?.name || t("profile.nameFallback")}
                </Text>
                <Text style={styles.profileEmail} numberOfLines={1}>
                  {user?.email || t("profile.emailFallback")}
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
                  <Text style={styles.metaLabel}>{t("profile.schoolLabel")}</Text>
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
                  <Text style={styles.metaLabel}>{t("profile.phoneLabel")}</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {user?.phone || "-"}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </StaggerItem>

        <StaggerItem index={1}>
          <View
            style={
              isGuardian && isWideDesktop
                ? styles.twoColTablet
                : styles.oneColStack
            }
          >
            {/* Kolom Kiri: Anak Terhubung (khusus wali) */}
            {isGuardian && (
              <View
                style={[styles.sectionColumn, isWideDesktop && styles.colLeft]}
              >
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text {...headingAria(2)} style={styles.sectionHeading}>
                      {t("profile.children.heading")}
                    </Text>
                    <Text style={styles.sectionSubheading}>
                      {students.length > 1
                        ? t("profile.children.hint.multi")
                        : t("profile.children.count", { count: students.length })}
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
                          {t("profile.children.empty")}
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
                                  t("profile.children.selected", {
                                    name: student.nickname || student.full_name,
                                  })
                                );
                              }}
                              style={styles.childSelectRow}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isActive }}
                              accessibilityLabel={t("profile.children.selectA11y", {
                                name: student.full_name,
                                className:
                                  student.class_name ||
                                  t("profile.children.classFallback"),
                              })}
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
                                  {t("profile.children.meta", {
                                    className:
                                      student.class_name ||
                                      t("profile.children.classFallback"),
                                    nis: student.nis,
                                    date: formatShortDateWib(
                                      language,
                                      student.birth_date
                                    ),
                                  })}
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
                                    {t("profile.children.active")}
                                  </Text>
                                </View>
                              ) : (
                                <Text style={styles.selectHintText}>
                                  {t("profile.children.select")}
                                </Text>
                              )}
                            </SpringPressable>
                          </React.Fragment>
                        );
                      })
                    )}
                  </View>
                </View>
              </View>
            )}

            {/* Kolom Kanan: Kontak Sekolah + Aksi & Pengaturan */}
            <View
              style={[
                styles.sectionColumn,
                isGuardian && isWideDesktop && styles.colRight,
              ]}
            >
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text {...headingAria(2)} style={styles.sectionHeading}>
                    {t("profile.contact.heading")}
                  </Text>
                  <Text style={styles.sectionSubheading}>
                    {t("profile.contact.subheading")}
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
                    title={t("profile.contact.admin.title")}
                    subtitle={t("profile.contact.admin.subtitle")}
                    rightPrimary="(021) 765-4321"
                    rightSecondary={t("profile.contact.admin.status")}
                    accessibilityLabel={t("profile.contact.admin.a11y", {
                      phone: "(021) 765-4321",
                    })}
                  />
                  <Separator />
                  <DarkIconRow
                    icon="medkit-outline"
                    title={t("profile.contact.health.title")}
                    subtitle={t("profile.contact.health.subtitle")}
                    rightPrimary="0812-3456-7890"
                    rightSecondary={t("profile.contact.health.status")}
                    rightSecondaryTone="danger"
                    accessibilityLabel={t("profile.contact.health.a11y", {
                      phone: "0812-3456-7890",
                    })}
                  />
                  <Separator />
                  <DarkIconRow
                    icon="shield-checkmark-outline"
                    title={t("profile.contact.security.title")}
                    subtitle={t("profile.contact.security.subtitle")}
                    rightPrimary="0813-9876-5432"
                    rightSecondary={t("profile.contact.security.status")}
                    accessibilityLabel={t("profile.contact.security.a11y", {
                      phone: "0813-9876-5432",
                    })}
                  />
                </View>
              </View>

              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text {...headingAria(2)} style={styles.sectionHeading}>
                    {t("profile.actions.heading")}
                  </Text>
                  <Text style={styles.sectionSubheading}>
                    {t("profile.actions.subheading")}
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
                    title={t("profile.notifications.title")}
                    subtitle={
                      unreadNotificationCount > 0
                        ? t("profile.notifications.subtitle.unread", {
                            count: unreadNotificationCount,
                          })
                        : t("profile.notifications.subtitle.read")
                    }
                    rightPrimary={
                      unreadNotificationCount > 0
                        ? `${unreadNotificationCount}`
                        : t("profile.notifications.open")
                    }
                    rightSecondary={
                      unreadNotificationCount > 0
                        ? t("profile.notifications.new")
                        : t("profile.notifications.read")
                    }
                    rightSecondaryTone={
                      unreadNotificationCount > 0 ? "info" : "neutral"
                    }
                    onPress={() => router.push("/notifications")}
                    accessibilityLabel={t("profile.notifications.a11y")}
                  />
                  <Separator />
                  <DarkIconRow
                    icon="key-outline"
                    title={t("profile.password.title")}
                    subtitle={t("profile.password.subtitle")}
                    rightPrimary={t("profile.password.action")}
                    onPress={() => {
                      setPasswordError(null);
                      setPasswordSuccess(null);
                      setPasswordSheetVisible(true);
                    }}
                    accessibilityLabel={t("profile.password.a11y")}
                  />
                  {user?.role === Role.ADMIN && (
                    <>
                      <Separator />
                      <DarkIconRow
                        icon="business-outline"
                        title={t("profile.school.title")}
                        subtitle={t("profile.school.subtitle", {
                          school: school.school_name,
                          bank: school.bank_name,
                        })}
                        rightPrimary={t("profile.school.action")}
                        onPress={openSchoolSheet}
                        accessibilityLabel={t("profile.school.a11y")}
                      />
                      <Separator />
                      <DarkIconRow
                        icon="download-outline"
                        title={t("profile.export.title")}
                        subtitle={exportMessage || t("profile.export.subtitle")}
                        rightPrimary={
                          exportingSchool
                            ? t("profile.export.actionLoading")
                            : t("profile.export.action")
                        }
                        onPress={() => { if (!exportingSchool) void handleSchoolExport(); }}
                        accessibilityLabel={t("profile.export.a11y")}
                      />
                      <Separator />
                      <DarkIconRow
                        icon="library-outline"
                        title={t("profile.master.title")}
                        subtitle={t("profile.master.subtitle")}
                        rightPrimary={t("profile.master.action")}
                        onPress={() => setMasterSheetVisible(true)}
                        accessibilityLabel={t("profile.master.a11y")}
                      />
                    </>
                  )}
                  <Separator />
                  <DarkIconRow
                    icon="information-circle-outline"
                    title={t("profile.appInfo.title")}
                    subtitle={t("profile.appInfo.subtitle", {
                      appName: variantConfig.appName,
                      school: school.school_name,
                    })}
                    rightPrimary={t("profile.appInfo.action")}
                    onPress={() => setAppInfoSheetVisible(true)}
                    accessibilityLabel={t("profile.appInfo.a11y")}
                  />
                  <Separator />
                  <DarkIconRow
                    icon="language-outline"
                    title={t("common.language")}
                    subtitle={t("language.rowSubtitle", {
                      language: getLanguageLabel(language, language),
                    })}
                    rightPrimary={t("profile.language.action")}
                    onPress={() => {
                      setLanguageNote(null);
                      setLanguageSheetVisible(true);
                    }}
                    accessibilityLabel={t("language.sheetTitle")}
                  />
                  <Separator />
                  <SpringPressable
                    onPress={() => setLogoutSheetVisible(true)}
                    style={styles.logoutActionRow}
                    accessibilityRole="button"
                    accessibilityLabel={t("profile.logout.a11y")}
                  >
                    <View style={styles.logoutIconBox}>
                      <Ionicons
                        name="log-out-outline"
                        size={19}
                        color={shadcn.status.danger.text}
                      />
                    </View>
                    <View style={styles.logoutTextCol}>
                      <Text style={styles.logoutRowTitle}>
                        {t("profile.logout.title")}
                      </Text>
                      <Text style={styles.logoutRowSubtitle}>
                        {t("profile.logout.subtitle")}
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
            </View>
          </View>
        </StaggerItem>
        </View>
      </ScrollView>

      {/* Pop-up Card Informasi Aplikasi */}
      <Sheet
        visible={appInfoSheetVisible}
        onClose={() => setAppInfoSheetVisible(false)}
        title={t("profile.appInfo.title")}
        variant="floating"
      >
        <View style={styles.sheetBody}>
          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t("profile.appInfo.appLabel")}</Text>
              <Text style={styles.infoValue}>{variantConfig.appName}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>
                {t("profile.appInfo.schoolLabel")}
              </Text>
              <Text style={styles.infoValue}>{school.school_name}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>
                {t("profile.appInfo.roleLabel")}
              </Text>
              <Text style={styles.infoValue}>{getRoleName(user?.role)}</Text>
            </View>
            <Separator style={styles.rowSeparator} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>
                {t("profile.appInfo.timezoneLabel")}
              </Text>
              <Text style={styles.infoValue}>
                {t("profile.appInfo.timezoneValue")}
              </Text>
            </View>
          </View>

          <Button
            title={t("common.close")}
            variant="outline"
            onPress={() => setAppInfoSheetVisible(false)}
            accessibilityLabel={t("profile.appInfo.closeA11y")}
          />
        </View>
      </Sheet>

      {/* Pop-up Card Bahasa Aplikasi */}
      <Sheet
        visible={languageSheetVisible}
        onClose={() => setLanguageSheetVisible(false)}
        title={t("language.sheetTitle")}
        variant="floating"
      >
        <View style={styles.sheetBody}>
          <Text style={styles.confirmText}>{t("language.sheetDescription")}</Text>
          <LanguageOptions
            onSelected={(next) => {
              setLanguageNote(next);
            }}
          />
          {Boolean(languageNote) && (
            <Alert
              variant="default"
              description={t("language.changed", {
                language: getLanguageLabel(languageNote!, language),
              })}
              icon={
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={shadcn.status.success.text}
                />
              }
            />
          )}
          <Button
            title={t("common.close")}
            variant="outline"
            onPress={() => setLanguageSheetVisible(false)}
            accessibilityLabel={t("language.sheetTitle")}
          />
        </View>
      </Sheet>

      {/* Pop-up Card Ubah Kata Sandi */}
      <Sheet
        visible={passwordSheetVisible}
        onClose={() => setPasswordSheetVisible(false)}
        title={t("profile.password.sheetTitle")}
        variant="floating"
      >
        <View style={styles.sheetBody}>
          {Boolean(passwordError) && (
            <Alert
              variant="destructive"
              title={t("profile.password.errorTitle")}
              description={passwordError!}
            />
          )}
          {Boolean(passwordSuccess) && (
            <Alert
              variant="default"
              title={t("profile.password.successTitle")}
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
            <Label required>{t("profile.password.currentLabel")}</Label>
            <Input
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder={t("profile.password.currentPlaceholder")}
              accessibilityLabel={t("profile.password.currentA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.password.newLabel")}</Label>
            <Input
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder={t("profile.password.newPlaceholder")}
              accessibilityLabel={t("profile.password.newA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.password.confirmLabel")}</Label>
            <Input
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder={t("profile.password.confirmPlaceholder")}
              accessibilityLabel={t("profile.password.confirmA11y")}
            />
          </View>
          <View style={styles.confirmActions}>
            <Button
              title={t("profile.password.submit")}
              variant="default"
              loading={passwordSubmitting}
              onPress={handleSubmitPasswordChange}
              accessibilityLabel={t("profile.password.submitA11y")}
            />
            <Button
              title={t("common.close")}
              variant="outline"
              disabled={passwordSubmitting}
              onPress={() => setPasswordSheetVisible(false)}
              accessibilityLabel={t("profile.password.closeA11y")}
            />
          </View>
        </View>
      </Sheet>

      {/* Pop-up Card Pengaturan Sekolah (Khusus Admin TU) */}
      <Sheet
        visible={schoolSheetVisible}
        onClose={() => setSchoolSheetVisible(false)}
        title={t("profile.school.title")}
        variant="floating"
      >
        <View style={styles.sheetBody}>
          {Boolean(schoolError) && (
            <Alert
              variant="destructive"
              title={t("profile.school.errorTitle")}
              description={schoolError!}
            />
          )}
          {Boolean(schoolSuccess) && (
            <Alert
              variant="default"
              title={t("profile.school.successTitle")}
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
            <Label required>{t("profile.school.nameLabel")}</Label>
            <Input
              value={schoolNameInput}
              onChangeText={setSchoolNameInput}
              placeholder={t("profile.school.namePlaceholder")}
              accessibilityLabel={t("profile.school.nameA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.school.bankLabel")}</Label>
            <Input
              value={bankNameInput}
              onChangeText={setBankNameInput}
              placeholder={t("profile.school.bankPlaceholder")}
              accessibilityLabel={t("profile.school.bankA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.school.accountLabel")}</Label>
            <Input
              value={bankAccountNoInput}
              onChangeText={setBankAccountNoInput}
              placeholder={t("profile.school.accountPlaceholder")}
              accessibilityLabel={t("profile.school.accountA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.school.holderLabel")}</Label>
            <Input
              value={bankAccountHolderInput}
              onChangeText={setBankAccountHolderInput}
              placeholder={t("profile.school.holderPlaceholder")}
              accessibilityLabel={t("profile.school.holderA11y")}
            />
          </View>
          <View style={styles.formField}>
            <Label required>{t("profile.school.receiptLabel")}</Label>
            <Input
              value={receiptFooterInput}
              onChangeText={setReceiptFooterInput}
              placeholder={t("profile.school.receiptPlaceholder")}
              accessibilityLabel={t("profile.school.receiptA11y")}
            />
          </View>
          <View style={styles.confirmActions}>
            <Button
              title={t("profile.school.submit")}
              variant="default"
              loading={schoolSubmitting}
              onPress={handleSubmitSchoolConfig}
              accessibilityLabel={t("profile.school.submitA11y")}
            />
            <Button
              title={t("common.close")}
              variant="outline"
              disabled={schoolSubmitting}
              onPress={() => setSchoolSheetVisible(false)}
              accessibilityLabel={t("profile.school.closeA11y")}
            />
          </View>
        </View>
      </Sheet>

      {/* Pop-up Card Konfirmasi Keluar */}
      <Sheet
        visible={logoutSheetVisible}
        onClose={() => setLogoutSheetVisible(false)}
        title={t("profile.logout.sheetTitle")}
        variant="floating"
      >
        <View style={styles.sheetBody}>
          <Text style={styles.confirmText}>
            {t("profile.logout.confirmText", {
              name: user?.name || t("roles.unknown"),
            })}
          </Text>
          <View style={styles.confirmActions}>
            <Button
              title={t("profile.logout.confirm")}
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
              accessibilityLabel={t("profile.logout.confirmA11y")}
            />
            <Button
              title={t("common.cancel")}
              variant="outline"
              disabled={loggingOut}
              onPress={() => setLogoutSheetVisible(false)}
              accessibilityLabel={t("profile.logout.cancelA11y")}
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
