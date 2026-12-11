import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { MessageThread, Role, Student } from "@neoschola/shared";
import {
  Card,
  Chip,
  Badge,
  Button,
  Input,
  Label,
  Sheet,
  StateView,
  Separator,
  Avatar,
  SpringPressable,
  StaggerItem,
  FadeSlideView,
  headingAria,
} from "../../components/ui";
import * as api from "../../lib/api";
import { useAuth } from "../../store/auth";
import { useI18n, type Language } from "../../i18n";
import type { TranslateKey } from "../../i18n/translate";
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

type MessageFilter = "ALL" | "UNREAD";

function parseWibTimestamp(raw?: string | null): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function getWibDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatWibThreadTime(
  raw: string | null | undefined,
  t: (key: TranslateKey, params?: Record<string, string | number>) => string,
  language: Language
): string {
  const date = parseWibTimestamp(raw);
  if (!date) return "";
  const locale = language === "id" ? "id-ID" : "en-GB";
  const now = new Date();
  const todayKey = getWibDayKey(now);
  const yesterdayKey = getWibDayKey(new Date(now.getTime() - 86400000));
  const msgKey = getWibDayKey(date);

  if (msgKey === todayKey) {
    const timeStr = new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return t("thr.timeWib", { time: timeStr });
  }
  if (msgKey === yesterdayKey) {
    return t("thr.yesterday");
  }
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  }).format(date);
}

export function StaffMessagesScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const { user } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [serviceHours, setServiceHours] = useState<string>(() =>
    t("thr.serviceHours.default")
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filter, setFilter] = useState<MessageFilter>("ALL");

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sheet Mulai Chat Baru
  const [composeVisible, setComposeVisible] = useState<boolean>(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [subject, setSubject] = useState<string>("");
  const [initialMessage, setInitialMessage] = useState<string>("");
  const [composeError, setComposeError] = useState<string | null>(null);
  const [sendingThread, setSendingThread] = useState<boolean>(false);

  const fetchThreads = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      const [threadsRes, studentsRes] = await Promise.all([
        api.getThreads(),
        api.getStudents().catch(() => ({ students: [] })),
      ]);
      setThreads(threadsRes.threads || []);
      const stList = studentsRes.students || [];
      setStudents(stList);
      const firstEligible = stList.find((s) =>
        user?.role === Role.TEACHER ? true : Boolean(s.homeroom_teacher_id)
      );
      if (firstEligible) {
        setSelectedStudentId((prev) => prev || firstEligible.id);
      }
      if (threadsRes.service_hours) {
        setServiceHours(threadsRes.service_hours.replace(/[\u2013\u2014]/g, "-"));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || t("thr.error.load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (!user) return;
    fetchThreads();
  }, [user, fetchThreads]);

  const studentClassMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const st of students) {
      if (st.class_name) {
        map[st.id] = st.class_name;
      }
    }
    return map;
  }, [students]);

  const totalUnread = useMemo(
    () => threads.reduce((acc, t) => acc + (t.unread_count || 0), 0),
    [threads]
  );

  const unreadThreadCount = useMemo(
    () => threads.filter((t) => (t.unread_count || 0) > 0).length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (filter === "UNREAD" && (t.unread_count || 0) <= 0) return false;
      if (!q) return true;
      const hay = [
        t.guardian_name,
        t.teacher_name,
        t.student_name,
        studentClassMap[t.student_id],
        t.subject,
        t.last_message,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [threads, filter, searchQuery, studentClassMap]);

  const chatCapableStudents = useMemo(() => {
    return students.filter((s) =>
      user?.role === Role.TEACHER ? true : Boolean(s.homeroom_teacher_id)
    );
  }, [students, user?.role]);

  const handleOpenCompose = () => {
    setComposeError(null);
    setSubject("");
    setInitialMessage("");
    if (!selectedStudentId && chatCapableStudents[0]) {
      setSelectedStudentId(chatCapableStudents[0].id);
    }
    setComposeVisible(true);
  };

  const handleCreateThread = async () => {
    const student = students.find((s) => s.id === selectedStudentId);
    const teacherId =
      user?.role === Role.TEACHER
        ? user.id
        : student?.homeroom_teacher_id || "";

    if (!student) {
      setComposeError(t("thr.error.student"));
      return;
    }
    if (!teacherId) {
      setComposeError(t("thr.error.homeroom"));
      return;
    }
    if (subject.trim().length < 3) {
      setComposeError(t("thr.error.subject"));
      return;
    }
    if (!initialMessage.trim()) {
      setComposeError(t("thr.error.message"));
      return;
    }

    setSendingThread(true);
    setComposeError(null);
    try {
      const res = await api.createThread({
        student_id: student.id,
        teacher_id: teacherId,
        subject: subject.trim(),
        initial_message: initialMessage.trim(),
      });
      setComposeVisible(false);
      router.push(`/(staff)/chat/${res.thread.id}` as any);
      fetchThreads(true);
    } catch (err: any) {
      setComposeError(err?.message || t("thr.error.create"));
    } finally {
      setSendingThread(false);
    }
  };

  const cleanServiceHours = serviceHours.replace(/[\u2013\u2014]/g, "-");
  const webNoOutline = Platform.select({
    web: { outlineStyle: "none" } as any,
    default: undefined,
  });

  return (
    <View style={[styles.container, isTablet && styles.containerDesktop]}>
      <ScrollView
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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchThreads(true)}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        <View style={[styles.scrollInner, isTablet && styles.desktopInner]}>
        {/* Header Responsif */}
        {isTablet ? (
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleCol}>
              <Text
                {...headingAria(1)}
                style={styles.headerTitle}
                numberOfLines={1}
              >
                {t("thr.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {isAdmin
                  ? t("thr.subtitle.admin")
                  : totalUnread > 0
                  ? t("thr.subtitle.unread", { count: totalUnread })
                  : t("thr.subtitle.default")}
              </Text>
            </View>

            <View style={styles.headerUtilityGroup}>
              {!isAdmin && chatCapableStudents.length > 0 && (
                <SpringPressable
                  onPress={handleOpenCompose}
                  style={styles.quickCreatePill}
                  accessibilityRole="button"
                  accessibilityLabel={t("thr.newMessageA11y")}
                >
                  <Ionicons name="add" size={16} color={bento.obsidianForeground} />
                  <Text style={styles.quickCreateText}>
                    {t("thr.newMessage")}
                  </Text>
                </SpringPressable>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.headerMobileStack}>
            <View style={styles.headerMobileUtilityBar}>
              {!isAdmin && chatCapableStudents.length > 0 ? (
                <SpringPressable
                  onPress={handleOpenCompose}
                  style={styles.quickCreatePill}
                  accessibilityRole="button"
                  accessibilityLabel={t("thr.newMessageA11y")}
                >
                  <Ionicons name="add" size={16} color={bento.obsidianForeground} />
                  <Text style={styles.quickCreateText}>
                    {t("thr.newMessage")}
                  </Text>
                </SpringPressable>
              ) : (
                <View />
              )}
            </View>

            <View style={styles.headerMobileTitleBlock}>
              <Text
                {...headingAria(1)}
                style={styles.headerTitle}
                numberOfLines={1}
              >
                {t("thr.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {isAdmin
                  ? t("thr.subtitle.admin")
                  : totalUnread > 0
                  ? t("thr.subtitle.unread", { count: totalUnread })
                  : t("thr.subtitle.default")}
              </Text>
            </View>
          </View>
        )}

        {/* Search + Filter Cepat */}
        <StaggerItem index={0} style={styles.controlsBlock}>
          <Input
            label={t("thr.searchLabel")}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("thr.searchPlaceholder")}
            containerStyle={styles.searchContainer}
            wrapperStyle={styles.searchWrapper}
            inputStyle={webNoOutline}
            leftAddon={
              <Ionicons
                name="search-outline"
                size={18}
                color={shadcn.mutedForeground}
              />
            }
            rightAddon={
              searchQuery ? (
                <SpringPressable
                  onPress={() => setSearchQuery("")}
                  style={styles.clearSearchBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t("thr.clearSearch")}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={shadcn.mutedForeground}
                  />
                </SpringPressable>
              ) : undefined
            }
            accessibilityLabel={t("thr.searchLabel")}
          />

          <View style={styles.filterRow}>
            <Chip
              label={t("thr.filter.all")}
              selected={filter === "ALL"}
              onPress={() => setFilter("ALL")}
              count={threads.length}
              accessibilityLabel={t("thr.filter.allA11y", {
                count: threads.length,
              })}
            />
            {!isAdmin && (
              <Chip
                label={t("thr.filter.unread")}
                selected={filter === "UNREAD"}
                onPress={() => setFilter("UNREAD")}
                count={unreadThreadCount}
                accessibilityLabel={t("thr.filter.unreadA11y", {
                  count: unreadThreadCount,
                })}
              />
            )}
          </View>

          <View style={styles.serviceHoursStrip}>
            <Ionicons
              name="time-outline"
              size={15}
              color={shadcn.mutedForeground}
            />
            <Text style={styles.serviceHoursText} numberOfLines={2}>
              {cleanServiceHours}
            </Text>
          </View>
        </StaggerItem>

        {loading && !refreshing ? (
          <StateView type="loading" message={t("thr.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("thr.error.title")}
            message={errorMessage}
            actionLabel={t("thr.retry")}
            onAction={() => fetchThreads()}
          />
        ) : filteredThreads.length === 0 ? (
          <StateView
            type="empty"
            title={
              filter === "UNREAD"
                ? t("thr.empty.readTitle")
                : searchQuery.trim()
                ? t("thr.empty.notFound")
                : t("thr.empty.none")
            }
            message={
              filter === "UNREAD"
                ? t("thr.empty.readBody")
                : searchQuery.trim()
                ? t("thr.empty.notFoundBody")
                : t("thr.empty.noneBody")
            }
          />
        ) : (
          <StaggerItem index={1}>
            <FadeSlideView transitionKey={`${filter}-${searchQuery.length > 0}`} offsetY={6}>
              <Card style={styles.threadsCard}>
                {filteredThreads.map((thread, index) => {
                  const unreadCount = thread.unread_count || 0;
                  const unread = unreadCount > 0;
                  const guardianName =
                    thread.guardian_name || t("thr.fallback.guardian");
                  const studentName =
                    thread.student_name || t("thr.fallback.student");
                  const className = studentClassMap[thread.student_id];
                  const studentContextBase = className
                    ? t("thr.context", {
                        student: studentName,
                        className,
                      })
                    : studentName;
                  const studentContext =
                    isAdmin && thread.teacher_name
                      ? t("thr.contextTeacher", {
                          context: studentContextBase,
                          teacher: thread.teacher_name,
                        })
                      : studentContextBase;
                  const formattedTime = formatWibThreadTime(
                    thread.last_message_at || thread.created_at,
                    t,
                    language
                  );

                  return (
                    <React.Fragment key={thread.id}>
                      {index > 0 && <Separator />}
                      <SpringPressable
                        onPress={() =>
                          router.push(`/(staff)/chat/${thread.id}` as any)
                        }
                        style={[
                          styles.threadRow,
                          unread && styles.threadRowUnread,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={t("thr.rowA11y", {
                          guardian: guardianName,
                          context: studentContext,
                          status: unread
                            ? t("thr.unreadA11y", { count: unreadCount })
                            : t("thr.readA11y"),
                        })}
                      >
                        <Avatar name={guardianName} size="md" />

                        <View style={styles.threadBodyCol}>
                          <View style={styles.threadTopLine}>
                            <Text
                              style={[
                                styles.threadGuardianName,
                                unread && styles.threadGuardianNameUnread,
                              ]}
                              numberOfLines={1}
                            >
                              {guardianName}
                            </Text>
                            <Text
                              style={[
                                styles.threadTimeText,
                                unread && styles.threadTimeUnread,
                              ]}
                            >
                              {formattedTime}
                            </Text>
                          </View>

                          <View style={styles.threadContextRow}>
                            <Badge
                              label={studentContext}
                              variant="outline"
                              style={styles.contextBadge}
                            />
                            <Text style={styles.threadSubjectText} numberOfLines={1}>
                              {thread.subject}
                            </Text>
                          </View>

                          <View style={styles.threadBottomLine}>
                            <Text
                              style={[
                                styles.threadPreviewText,
                                unread && styles.threadPreviewUnread,
                              ]}
                              numberOfLines={1}
                            >
                              {thread.last_message || t("thr.noMessage")}
                            </Text>

                            {unread && (
                              <View style={styles.unreadObsidianPill}>
                                <Text style={styles.unreadObsidianText}>
                                  {unreadCount > 99 ? "99+" : unreadCount}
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
            </FadeSlideView>
          </StaggerItem>
        )}
        </View>

        {/* Sheet Mulai Percakapan Baru */}
        {!isAdmin && (
          <Sheet
            visible={composeVisible}
            onClose={() => setComposeVisible(false)}
            title={t("thr.compose.title")}
            variant="floating"
          >
            <View style={styles.sheetBody}>
              {Boolean(composeError) && (
                <View style={styles.formErrorBox}>
                  <Ionicons
                    name="alert-circle"
                    size={18}
                    color={shadcn.status.danger.text}
                  />
                  <Text style={styles.formErrorText}>{composeError}</Text>
                </View>
              )}

              <Label required>{t("thr.compose.studentLabel")}</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.studentChipsScroll}
              >
                {chatCapableStudents.map((st) => {
                  const isSelected = selectedStudentId === st.id;
                  return (
                    <SpringPressable
                      key={st.id}
                      style={[
                        styles.choiceChip,
                        isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                      ]}
                      onPress={() => setSelectedStudentId(st.id)}
                      accessibilityRole="button"
                      accessibilityLabel={t("thr.compose.studentA11y", {
                        name: st.full_name,
                      })}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          isSelected
                            ? styles.choiceChipTextSelected
                            : styles.choiceChipTextUnselected,
                        ]}
                      >
                        {t("thr.compose.studentChip", {
                          name: st.full_name,
                          className:
                            st.class_name || t("thr.fallback.student"),
                        })}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>

              <Label required>{t("thr.compose.subjectLabel")}</Label>
              <Input
                value={subject}
                onChangeText={setSubject}
                placeholder={t("thr.compose.subjectPlaceholder")}
                inputStyle={webNoOutline}
                accessibilityLabel={t("thr.compose.subjectA11y")}
              />

              <Label required>{t("thr.compose.messageLabel")}</Label>
              <Input
                value={initialMessage}
                onChangeText={setInitialMessage}
                placeholder={t("thr.compose.messagePlaceholder")}
                multiline
                numberOfLines={3}
                inputStyle={webNoOutline}
                accessibilityLabel={t("thr.compose.messageA11y")}
              />

              <Button
                title={
                  sendingThread
                    ? t("thr.compose.sending")
                    : t("thr.compose.send")
                }
                onPress={handleCreateThread}
                loading={sendingThread}
                style={styles.sheetSubmitBtn}
              />
            </View>
          </Sheet>
        )}
      </ScrollView>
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
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: 4,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: typography.size.xl,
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
    flexShrink: 0,
    gap: spacing.sm,
  },
  headerMobileStack: {
    gap: 10,
    paddingVertical: 4,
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
  quickCreatePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  quickCreateText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  controlsBlock: {
    gap: spacing.sm,
  },
  searchContainer: {
    marginBottom: 0,
  },
  searchWrapper: {
    borderColor: shadcn.input,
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
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  serviceHoursStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: bento.pillSurface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  serviceHoursText: {
    flex: 1,
    minWidth: 0,
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  threadsCard: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
  },
  threadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
  },
  threadRowUnread: {
    backgroundColor: bento.iceBlue,
  },
  threadBodyCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  threadTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  threadGuardianName: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.semibold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
  },
  threadGuardianNameUnread: {
    fontFamily: typography.family.bold,
  },
  threadTimeText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    fontVariant: ["tabular-nums"],
    color: shadcn.mutedForeground,
  },
  threadTimeUnread: {
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  threadContextRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
    minWidth: 0,
  },
  contextBadge: {
    backgroundColor: shadcn.background,
    maxWidth: "100%",
  },
  threadSubjectText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
  threadBottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  threadPreviewText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  threadPreviewUnread: {
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  unreadObsidianPill: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadObsidianText: {
    fontFamily: typography.family.bold,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    color: bento.obsidianForeground,
  },
  sheetBody: {
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  formErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: shadcn.status.danger.bg,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  formErrorText: {
    fontFamily: typography.family.regular,
    color: shadcn.status.danger.text,
    fontSize: typography.size.xs,
    flex: 1,
  },
  studentChipsScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  choiceChip: {
    height: touchTarget.minHeight,
    minHeight: touchTarget.minHeight,
    minWidth: 92,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceChipSelected: {
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  choiceChipUnselected: {
    backgroundColor: shadcn.background,
    borderColor: shadcn.border,
  },
  choiceChipText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
  },
  choiceChipTextSelected: {
    fontFamily: typography.family.semibold,
    color: bento.obsidianForeground,
  },
  choiceChipTextUnselected: {
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  sheetSubmitBtn: {
    marginTop: spacing.sm,
    minHeight: touchTarget.minHeight,
  },
});
