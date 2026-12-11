import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  RefreshControl,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { MessageThread } from "@neoschola/shared";
import {
  Screen,
  Card,
  Chip,
  Button,
  Input,
  Label,
  Sheet,
  Alert,
  Avatar,
  Separator,
  StateView,
  SpringPressable,
  StaggerItem,
  headingAria,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import { useI18n } from "../../i18n";
import type { Language } from "../../i18n/types";
import * as api from "../../lib/api";
import {
  bento,
  breakpoints,
  layout,
  shadcn,
  spacing,
  radius,
  typography,
  touchTarget,
} from "../../theme/tokens";

type ThreadFilter = "SEMUA" | "BELUM_DIBACA";

const SHORT_MONTHS: Record<Language, string[]> = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

function getWibTodayKey(): string {
  const wib = new Date(Date.now() + 7 * 3600000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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

function formatWibThreadTime(dateStr: string, language: Language): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;

  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const dNum = wib.getUTCDate();
  const d = String(dNum).padStart(2, "0");
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");

  if (`${y}-${m}-${d}` === getWibTodayKey()) {
    return `${hh}:${mm} WIB`;
  }
  const months = SHORT_MONTHS[language] ?? SHORT_MONTHS.id;
  return `${dNum} ${months[wib.getUTCMonth()]}, ${hh}:${mm} WIB`;
}

export function ThreadsScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const { students, activeStudentId } = useAuth();

  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [serviceHours, setServiceHours] = useState<string>(
    t("msg.serviceHoursDefault")
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<ThreadFilter>("SEMUA");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sheet Pesan Baru
  const [newThreadModalVisible, setNewThreadModalVisible] =
    useState<boolean>(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [subject, setSubject] = useState<string>("");
  const [initialMessage, setInitialMessage] = useState<string>("");
  const [creatingThread, setCreatingThread] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchThreads = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      const res = await api.getThreads();
      setThreads(res.threads || []);
      if (res.service_hours) {
        setServiceHours(res.service_hours.replace(/[\u2013\u2014]/g, " - "));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || t("msg.error.load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  const totalUnreadCount = useMemo(
    () => threads.reduce((acc, t) => acc + (t.unread_count || 0), 0),
    [threads]
  );

  const unreadThreadsCount = useMemo(
    () => threads.filter((t) => (t.unread_count || 0) > 0).length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((thread) => {
      if (activeFilter === "BELUM_DIBACA" && !(thread.unread_count && thread.unread_count > 0)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        thread.teacher_name || "",
        thread.student_name || "",
        thread.subject || "",
        thread.last_message || "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [threads, activeFilter, searchQuery]);

  const handleOpenNewThreadModal = () => {
    setSelectedStudentId(activeStudentId || students[0]?.id || "");
    setSubject("");
    setInitialMessage("");
    setFormError(null);
    setNewThreadModalVisible(true);
  };

  const selectedStudent = useMemo(
    () =>
      students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null,
    [students, selectedStudentId]
  );
  const recipientTeacherId = selectedStudent?.homeroom_teacher_id ?? null;
  const recipientTeacherName = selectedStudent?.homeroom_teacher_name ?? null;

  const handleCreateThread = async () => {
    if (!selectedStudentId) {
      setFormError(t("msg.error.selectChild"));
      return;
    }
    if (!recipientTeacherId) {
      setFormError(t("msg.error.noTeacher"));
      return;
    }
    if (!subject.trim()) {
      setFormError(t("msg.error.subject"));
      return;
    }
    if (!initialMessage.trim()) {
      setFormError(t("msg.error.message"));
      return;
    }

    setFormError(null);
    setCreatingThread(true);

    try {
      const res = await api.createThread({
        student_id: selectedStudentId,
        teacher_id: recipientTeacherId,
        subject: subject.trim(),
        initial_message: initialMessage.trim(),
      });

      setNewThreadModalVisible(false);
      router.push(`/(tabs)/chat/${res.thread.id}` as any);
      fetchThreads(false);
    } catch (err: any) {
      setFormError(err?.message || t("msg.error.create"));
    } finally {
      setCreatingThread(false);
    }
  };

  const headerSubtitle =
    totalUnreadCount > 0
      ? t("msg.headerUnread", { count: totalUnreadCount })
      : t("msg.headerSubtitle");

  const renderNewMessageButton = () => (
    <SpringPressable
      onPress={handleOpenNewThreadModal}
      style={styles.headerCtaButton}
      accessibilityRole="button"
      accessibilityLabel={t("msg.newMessageA11y")}
    >
      <Ionicons name="add" size={16} color={bento.obsidianForeground} />
      <Text style={styles.headerCtaText}>{t("msg.newMessage")}</Text>
    </SpringPressable>
  );

  return (
    <Screen
      scroll={false}
      headerShown={false}
      style={[styles.screen, isTablet && styles.screenDesktop]}
    >
      <ScrollView
        style={[styles.container, isTablet && styles.containerDesktop]}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: responsiveHorizontalPadding,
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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchThreads(true)}
            tintColor={shadcn.primary}
            colors={[shadcn.primary]}
          />
        }
      >
        <View style={[styles.scrollInner, isTablet && styles.desktopInner]}>
        {/* Header Tenang + CTA Primer + Pesan Guru */}
        <View style={styles.headerContainer}>
          {isTablet ? (
            <View style={styles.headerTopRow}>
              <View style={styles.headerTitleCol}>
                <Text
                  {...headingAria(1)}
                  style={styles.headerTitle}
                  numberOfLines={1}
                >
                  {t("msg.title")}
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {headerSubtitle}
                </Text>
              </View>
              <View style={styles.headerUtilityGroup}>
                {renderNewMessageButton()}
              </View>
            </View>
          ) : (
            <View style={styles.headerMobileStack}>
              <View style={styles.headerMobileUtilityBar}>
                {renderNewMessageButton()}
              </View>
              <View style={styles.headerMobileTitleBlock}>
                <Text
                  {...headingAria(1)}
                  style={styles.headerTitle}
                  numberOfLines={1}
                >
                  {t("msg.title")}
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {headerSubtitle}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Search Bar + Filter Cepat + Jam Respons */}
        <StaggerItem index={0} style={styles.controlsStack}>
          <View style={styles.searchGroup}>
            <Text style={styles.searchLabel}>{t("msg.searchLabel")}</Text>
            <View style={styles.searchBar}>
              <Ionicons
                name="search-outline"
                size={18}
                color={shadcn.mutedForeground}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t("msg.searchPlaceholder")}
                placeholderTextColor={shadcn.mutedForeground}
                style={styles.searchInput}
                accessibilityLabel={t("msg.searchLabel")}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <SpringPressable
                  onPress={() => setSearchQuery("")}
                  style={styles.clearSearchBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t("msg.clearSearch")}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              )}
            </View>
          </View>

          <View style={styles.filterRow}>
            <Chip
              label={t("msg.filter.all")}
              count={threads.length}
              selected={activeFilter === "SEMUA"}
              onPress={() => setActiveFilter("SEMUA")}
              accessibilityLabel={t("msg.filter.allA11y", {
                count: threads.length,
              })}
            />
            <Chip
              label={t("msg.filter.unread")}
              count={unreadThreadsCount}
              selected={activeFilter === "BELUM_DIBACA"}
              onPress={() => setActiveFilter("BELUM_DIBACA")}
              accessibilityLabel={t("msg.filter.unreadA11y", {
                count: unreadThreadsCount,
              })}
            />
          </View>

          <View style={styles.serviceHoursStrip}>
            <Ionicons
              name="time-outline"
              size={15}
              color={bento.pastelMutedText}
            />
            <Text style={styles.serviceHoursText} numberOfLines={2}>
              {t("msg.serviceHours", { hours: serviceHours })}
            </Text>
          </View>
        </StaggerItem>

        {/* Konten Daftar Percakapan */}
        {loading ? (
          <StateView type="loading" message={t("msg.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("msg.error.title")}
            message={errorMessage}
            actionLabel={t("msg.reload")}
            onAction={() => fetchThreads(false)}
          />
        ) : threads.length === 0 ? (
          <StateView
            type="empty"
            title={t("msg.empty.title")}
            message={t("msg.empty.body")}
            actionLabel={t("msg.empty.action")}
            onAction={handleOpenNewThreadModal}
          />
        ) : filteredThreads.length === 0 ? (
          <StateView
            type="empty"
            title={t("msg.searchEmpty.title")}
            message={t("msg.searchEmpty.body")}
            actionLabel={t("msg.searchEmpty.action")}
            onAction={() => {
              setSearchQuery("");
              setActiveFilter("SEMUA");
            }}
          />
        ) : (
          <StaggerItem index={1}>
            <Card style={styles.threadsCard}>
              {filteredThreads.map((thread, index) => {
                const hasUnread = Boolean(
                  thread.unread_count && thread.unread_count > 0
                );
                const teacherName =
                  thread.teacher_name || t("msg.teacherFallback");
                const studentName =
                  thread.student_name || t("msg.studentFallback");
                const formattedTime = formatWibThreadTime(
                  thread.last_message_at || thread.created_at,
                  language
                );

                return (
                  <React.Fragment key={thread.id}>
                    {index > 0 && <Separator />}
                    <SpringPressable
                      style={[
                        styles.threadRow,
                        hasUnread && styles.threadRowUnread,
                      ]}
                      onPress={() =>
                        router.push(`/(tabs)/chat/${thread.id}` as any)
                      }
                      accessibilityRole="button"
                      accessibilityLabel={t("msg.rowA11y", {
                        teacher: teacherName,
                        student: studentName,
                        subject: thread.subject,
                        unread: hasUnread
                          ? t("msg.rowUnread", {
                              count: thread.unread_count ?? 0,
                            })
                          : "",
                      })}
                    >
                      <Avatar name={teacherName} size="md" />

                      <View style={styles.threadContentCol}>
                        <View style={styles.threadTopRow}>
                          <Text
                            style={[
                              styles.threadTeacherName,
                              hasUnread && styles.threadTeacherNameUnread,
                            ]}
                            numberOfLines={1}
                          >
                            {teacherName}
                          </Text>
                          <Text style={styles.threadTimeText}>
                            {formattedTime}
                          </Text>
                        </View>

                        <Text style={styles.threadContextLine} numberOfLines={1}>
                          {t("msg.rowContext", {
                            student: studentName,
                            subject: thread.subject,
                          })}
                        </Text>

                        <View style={styles.threadBottomRow}>
                          <Text
                            style={[
                              styles.threadSnippet,
                              hasUnread && styles.threadSnippetUnread,
                            ]}
                            numberOfLines={1}
                          >
                            {thread.last_message || t("msg.noMessage")}
                          </Text>
                          {hasUnread && (
                            <View style={styles.unreadPill}>
                              <Text style={styles.unreadPillText}>
                                {thread.unread_count}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </SpringPressable>
                  </React.Fragment>
                );
              })}
            </Card>
          </StaggerItem>
        )}
        </View>
      </ScrollView>

      {/* Sheet Form Buat Pesan Baru */}
      <Sheet
        visible={newThreadModalVisible}
        onClose={() => setNewThreadModalVisible(false)}
        title={t("msg.form.title")}
        variant="floating"
      >
        <View style={styles.newThreadForm}>
          <Label>{t("msg.form.recipient")}</Label>
          {recipientTeacherId && recipientTeacherName ? (
            <View style={styles.recipientRow}>
              <Avatar name={recipientTeacherName} size="md" />
              <View style={styles.recipientTextCol}>
                <Text style={styles.recipientName}>{recipientTeacherName}</Text>
                <Text style={styles.recipientRole}>
                  {selectedStudent?.class_name
                    ? t("msg.role.homeroomClass", {
                        className: selectedStudent.class_name,
                      })
                    : t("msg.teacherFallback")}
                </Text>
              </View>
            </View>
          ) : (
            <Alert
              variant="default"
              title={t("msg.teacherUnset.title")}
              description={t("msg.teacherUnset.body", {
                className:
                  selectedStudent?.class_name ||
                  t("msg.teacherUnset.classFallback"),
              })}
              icon={
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color={shadcn.foreground}
                />
              }
              style={styles.serviceAlert}
            />
          )}

          <Separator style={styles.formSeparator} />

          {students.length > 0 && (
            <View style={styles.formGroup}>
              <Label required>{t("msg.form.studentRequired")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.studentChipsScrollView}
                contentContainerStyle={styles.studentChipsScroll}
              >
                {students.map((student) => (
                  <Chip
                    key={student.id}
                    label={t("msg.form.studentChip", {
                      name: student.nickname || student.full_name,
                      className:
                        student.class_name || t("msg.studentFallback"),
                    })}
                    selected={selectedStudentId === student.id}
                    onPress={() => setSelectedStudentId(student.id)}
                    accessibilityLabel={t("msg.form.studentA11y", {
                      name: student.full_name,
                    })}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          <View style={styles.formGroup}>
            <Label required>{t("msg.form.subject")}</Label>
            <Input
              placeholder={t("msg.form.subjectPlaceholder")}
              value={subject}
              onChangeText={setSubject}
              accessibilityLabel={t("msg.form.subjectA11y")}
            />
          </View>

          <View style={styles.formGroup}>
            <Label required>{t("msg.form.message")}</Label>
            <Input
              placeholder={t("msg.form.messagePlaceholder")}
              value={initialMessage}
              onChangeText={setInitialMessage}
              multiline
              numberOfLines={4}
              accessibilityLabel={t("msg.form.messageA11y")}
            />
          </View>

          {Boolean(formError) && (
            <Alert
              variant="destructive"
              title={t("msg.form.errorTitle")}
              description={formError || ""}
              style={styles.formAlert}
            />
          )}

          <Separator style={styles.formSeparator} />

          <View style={styles.formButtonRow}>
            <Button
              title={t("msg.form.send")}
              variant="default"
              disabled={!recipientTeacherId || creatingThread}
              loading={creatingThread}
              onPress={handleCreateThread}
              leftIcon={
                <Ionicons
                  name="paper-plane-outline"
                  size={18}
                  color={shadcn.primaryForeground}
                />
              }
              accessibilityLabel={t("msg.form.sendA11y")}
            />
            <Button
              title={t("msg.form.cancel")}
              variant="outline"
              onPress={() => setNewThreadModalVisible(false)}
              accessibilityLabel={t("msg.form.cancelA11y")}
            />
          </View>
        </View>
      </Sheet>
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
  container: {
    flex: 1,
    backgroundColor: bento.surface,
  },
  containerDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollInner: {
    gap: layout.bentoGap,
  },
  desktopInner: {
    width: "100%",
    maxWidth: 920,
    alignSelf: "center",
  },
  headerContainer: {
    paddingVertical: 4,
  },
  headerMobileStack: {
    gap: 10,
  },
  headerMobileUtilityBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  headerMobileTitleBlock: {
    gap: 2,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 180,
  },
  headerTitle: {
    fontSize: typography.size.xxl,
    fontWeight: typography.weight.bold,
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
  headerUtilityGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerCtaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    gap: 6,
  },
  headerCtaText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  controlsStack: {
    gap: spacing.sm,
  },
  searchGroup: {
    gap: 6,
  },
  searchLabel: {
    fontSize: 13,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.input,
    backgroundColor: bento.surface,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minHeight,
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: shadcn.foreground,
    paddingVertical: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  clearSearchBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  serviceHoursStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: bento.pillSurface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  serviceHoursText: {
    flex: 1,
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  serviceAlert: {},
  threadsCard: {
    borderRadius: radius.xxl,
    padding: 0,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.card,
    minWidth: 0,
  },
  threadRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: touchTarget.minHeight + 18,
    gap: spacing.md,
    backgroundColor: shadcn.card,
  },
  threadRowUnread: {
    backgroundColor: bento.iceBlue,
  },
  threadContentCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  threadTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  threadTeacherName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    flex: 1,
    minWidth: 0,
  },
  threadTeacherNameUnread: {
    fontFamily: typography.family.bold,
  },
  threadTimeText: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    fontVariant: ["tabular-nums"],
  },
  threadContextLine: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  threadBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: 2,
  },
  threadSnippet: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    flex: 1,
    minWidth: 0,
  },
  threadSnippetUnread: {
    color: shadcn.foreground,
    fontFamily: typography.family.semibold,
  },
  unreadPill: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.full,
    minWidth: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  unreadPillText: {
    color: bento.obsidianForeground,
    fontSize: 12,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
  },
  newThreadForm: {
    paddingBottom: spacing.xxl,
  },
  recipientRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.secondary,
    marginBottom: spacing.xs,
    minHeight: touchTarget.minHeight,
  },
  recipientTextCol: {
    flex: 1,
    minWidth: 0,
  },
  recipientName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  recipientRole: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    marginTop: 2,
  },
  formGroup: {
    marginBottom: spacing.md,
  },
  studentChipsScrollView: {
    flexGrow: 0,
  },
  studentChipsScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  formSeparator: {
    marginVertical: spacing.md,
  },
  formAlert: {
    marginBottom: spacing.md,
  },
  formButtonRow: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});

export default ThreadsScreen;
