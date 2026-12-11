import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Role, type Message, type MessageThread } from "@neoschola/shared";
import {
  Screen,
  Input,
  Button,
  Avatar,
  Alert,
  StateView,
  SpringPressable,
  FadeSlideView,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import { useI18n } from "../../i18n";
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

const GUARDIAN_QUICK_REPLIES = [
  "chat.quick.g1",
  "chat.quick.g2",
  "chat.quick.g3",
] as const;

const STAFF_QUICK_REPLIES = [
  "chat.quick.s1",
  "chat.quick.s2",
  "chat.quick.s3",
] as const;

export function ChatScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const isReadOnlyAdmin = user?.role === Role.ADMIN;
  const isStaff = user?.role === Role.TEACHER || user?.role === Role.ADMIN;
  const quickReplies = isStaff ? STAFF_QUICK_REPLIES : GUARDIAN_QUICK_REPLIES;

  const [thread, setThread] = useState<MessageThread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Input kirim pesan
  const [inputContent, setInputContent] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [serviceHours, setServiceHours] = useState<string>(
    t("chat.serviceHoursDefault")
  );

  const scrollViewRef = useRef<ScrollView>(null);

  const loadThreadAndMessages = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await api.getThreadMessages(id);
      setMessages(res.messages || []);
      if (res.thread) {
        setThread(res.thread);
      }
      if (res.service_hours) {
        setServiceHours(res.service_hours.replace(/[\u2013\u2014]/g, " - "));
      }
      // Tandai percakapan telah dibaca (hanya jika peserta, bukan admin read-only)
      if (user && !isReadOnlyAdmin) {
        api.markThreadRead(id).catch(() => {});
      }
    } catch (err: any) {
      setErrorMessage(err?.message || t("chat.error.load"));
    } finally {
      setLoading(false);
    }
  }, [id, user, isReadOnlyAdmin]);

  useEffect(() => {
    loadThreadAndMessages();
  }, [loadThreadAndMessages]);

  // Scroll otomatis ke paling bawah saat pesan bertambah
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  const handleSendMessage = async () => {
    if (isReadOnlyAdmin || !id || !inputContent.trim() || sending) return;

    const contentToSend = inputContent.trim();
    setInputContent("");
    setSendError(null);
    setSending(true);

    try {
      const res = await api.sendThreadMessage(id, { content: contentToSend });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      setInputContent(contentToSend);
      setSendError(err?.message || t("chat.error.send"));
    } finally {
      setSending(false);
    }
  };

  const formatMessageTime = (isoString: string) => {
    if (!isoString) return "";
    const normalized =
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(isoString.trim())
        ? `${isoString.trim().replace(" ", "T")}Z`
        : isoString;
    const date = new Date(normalized);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString(language === "id" ? "id-ID" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    });
  };

  return (
    <Screen scroll={false} headerShown={false} safeAreaEdges={["top", "bottom"]}>
      <View style={styles.headerBar}>
        <View
          style={[
            styles.headerInner,
            { paddingHorizontal: responsiveHorizontalPadding },
            isTablet && styles.desktopMaxWidth,
          ]}
        >
          <SpringPressable
            style={styles.backButton}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace(isStaff ? "/(staff)/pesan" : "/(tabs)/pesan");
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={t("chat.backA11y")}
          >
            <Ionicons name="arrow-back" size={20} color={shadcn.foreground} />
          </SpringPressable>

          <Avatar
            name={thread?.teacher_name || t("chat.teacherFallback")}
            size="sm"
            style={styles.headerAvatar}
          />

          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {thread?.subject || t("chat.roomFallback")}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {thread
                ? isReadOnlyAdmin
                  ? t("chat.subtitleAdmin", {
                      guardian:
                        thread.guardian_name || t("chat.guardianFallback"),
                      teacher:
                        thread.teacher_name || t("chat.teacherShort"),
                      student:
                        thread.student_name || t("chat.studentFallback"),
                    })
                  : t("chat.subtitle", {
                      teacher:
                        thread.teacher_name || t("chat.teacherFallback"),
                      student:
                        thread.student_name || t("chat.studentFallback"),
                    })
                : t("chat.loadingInfo")}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.serviceHoursStrip}>
        <View
          style={[
            styles.serviceHoursInner,
            { paddingHorizontal: responsiveHorizontalPadding },
            isTablet && styles.desktopMaxWidth,
          ]}
        >
          <Ionicons
            name="time-outline"
            size={14}
            color={shadcn.mutedForeground}
            style={styles.serviceHoursIcon}
          />
          <Text style={styles.serviceHoursText} numberOfLines={1}>
            {serviceHours}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        {/* Area Pesan */}
        {loading ? (
          <StateView type="loading" message={t("chat.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("chat.error.title")}
            message={errorMessage}
            actionLabel={t("chat.retry")}
            onAction={loadThreadAndMessages}
          />
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            decelerationRate="normal"
            bounces={true}
          >
            <View
              style={[
                {
                  paddingHorizontal: responsiveHorizontalPadding,
                  paddingVertical: 20,
                },
                isTablet && styles.desktopMaxWidth,
              ]}
            >
            {/* Notifikasi Monokrom Resmi Percakapan */}
            {thread && (
              <Alert
                variant="default"
                title={
                  isReadOnlyAdmin
                    ? t("chat.adminMode.title")
                    : t("chat.official.title")
                }
                description={
                  isReadOnlyAdmin
                    ? t("chat.adminMode.desc", {
                        guardian:
                          thread.guardian_name || t("chat.guardianFallback"),
                        teacher:
                          thread.teacher_name || t("chat.teacherShort"),
                        student:
                          thread.student_name || t("chat.studentFallback"),
                      })
                    : t("chat.official.desc", {
                        teacher:
                          thread.teacher_name || t("chat.teacherFallback"),
                        student:
                          thread.student_name || t("chat.studentFallback"),
                      })
                }
                icon={
                  <Ionicons
                    name={isReadOnlyAdmin ? "eye-outline" : "shield-checkmark-outline"}
                    size={20}
                    color={shadcn.foreground}
                  />
                }
                style={styles.threadAlert}
              />
            )}

            {messages.length === 0 ? (
              <View style={styles.emptyMessagesBox}>
                <Text style={styles.emptyMessagesText}>
                  {isReadOnlyAdmin
                    ? t("chat.empty.admin")
                    : t("chat.empty.user")}
                </Text>
              </View>
            ) : (
              messages.map((msg) => {
                const isMyMessage = msg.sender_id === user?.id;
                return (
                  <FadeSlideView
                    key={msg.id}
                    offsetY={6}
                    style={[
                      styles.bubbleRow,
                      isMyMessage ? styles.bubbleRowMy : styles.bubbleRowPartner,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubbleCard,
                        isMyMessage
                          ? styles.bubbleCardMy
                          : styles.bubbleCardPartner,
                      ]}
                    >
                      {/* Nama Pengirim pada lawan bicara */}
                      {!isMyMessage && Boolean(msg.sender_name) && (
                        <Text style={styles.senderNameText}>
                          {msg.sender_name}
                        </Text>
                      )}

                      <Text
                        style={[
                          styles.messageText,
                          isMyMessage
                            ? styles.messageTextMy
                            : styles.messageTextPartner,
                        ]}
                      >
                        {msg.content}
                      </Text>

                      <View style={styles.bubbleFooter}>
                        <Text
                          style={[
                            styles.messageTimeText,
                            isMyMessage
                              ? styles.messageTimeTextMy
                              : styles.messageTimeTextPartner,
                          ]}
                        >
                          {formatMessageTime(msg.created_at)}
                        </Text>
                        {isMyMessage && (
                          <Ionicons
                            name="checkmark-done"
                            size={14}
                            color={bento.iceBlueCta}
                            style={styles.checkIcon}
                          />
                        )}
                      </View>
                    </View>
                  </FadeSlideView>
                );
              })
            )}
            </View>
          </ScrollView>
        )}

        {/* Quick Reply Chips + Composer Bawah Rounded Pill atau Read-only Admin Bar */}
        {isReadOnlyAdmin ? (
          <View style={styles.readOnlyAdminSection}>
            <View
              style={[
                styles.readOnlyAdminBar,
                { paddingHorizontal: responsiveHorizontalPadding },
                isTablet && styles.desktopMaxWidth,
              ]}
            >
              <Ionicons
                name="eye-outline"
                size={18}
                color={shadcn.mutedForeground}
                style={styles.readOnlyAdminIcon}
              />
              <Text style={styles.readOnlyAdminText}>
                {t("chat.readOnly")}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.composerSection}>
            <View style={isTablet ? styles.desktopMaxWidth : undefined}>
              <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickReplyStrip}
              contentContainerStyle={[
                styles.quickReplyContent,
                { paddingHorizontal: responsiveHorizontalPadding },
              ]}
              keyboardShouldPersistTaps="handled"
            >
              {quickReplies.map((replyKey) => (
                <SpringPressable
                  key={replyKey}
                  onPress={() => setInputContent(t(replyKey))}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  style={styles.quickReplyChip}
                  accessibilityRole="button"
                  accessibilityLabel={t("chat.quickReplyA11y", {
                    text: t(replyKey),
                  })}
                >
                  <Text style={styles.quickReplyChipText}>
                    {t(replyKey)}
                  </Text>
                </SpringPressable>
              ))}
            </ScrollView>

            {Boolean(sendError) && (
              <View
                accessibilityLiveRegion="polite"
                style={[
                  styles.sendErrorWrap,
                  { paddingHorizontal: responsiveHorizontalPadding },
                ]}
              >
                <Alert
                  variant="destructive"
                  title={t("chat.sendError.title")}
                  description={sendError!}
                  style={styles.sendErrorAlert}
                />
              </View>
            )}

            <View
              style={[
                styles.composerBar,
                {
                  paddingHorizontal: responsiveHorizontalPadding,
                },
              ]}
            >
              <View style={styles.composerInputCol}>
                <Input
                  label={
                    isStaff ? t("chat.input.reply") : t("chat.input.message")
                  }
                  placeholder={
                    isStaff
                      ? t("chat.placeholder.staff")
                      : t("chat.placeholder.guardian")
                  }
                  value={inputContent}
                  onChangeText={(text) => {
                    setInputContent(text);
                    if (sendError) setSendError(null);
                  }}
                  containerStyle={styles.inputContainer}
                  wrapperStyle={styles.inputWrapperPill}
                  inputStyle={styles.inputField}
                  accessibilityLabel={
                    isStaff
                      ? t("chat.inputA11y.staff")
                      : t("chat.inputA11y.guardian")
                  }
                />
              </View>
              <Button
                variant="default"
                size="icon"
                loading={sending}
                disabled={!inputContent.trim() || sending}
                onPress={handleSendMessage}
                leftIcon={
                  <Ionicons
                    name="send"
                    size={18}
                    color={shadcn.primaryForeground}
                  />
                }
                accessibilityLabel={t("chat.sendA11y")}
                style={styles.sendButton}
              />
            </View>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  desktopMaxWidth: {
    width: "100%",
    maxWidth: 920,
    alignSelf: "center",
  },
  headerBar: {
    backgroundColor: shadcn.background,
    borderBottomWidth: 1,
    borderBottomColor: shadcn.border,
  },
  headerInner: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  serviceHoursStrip: {
    backgroundColor: shadcn.muted,
    borderBottomWidth: 1,
    borderBottomColor: shadcn.border,
  },
  serviceHoursInner: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  serviceHoursIcon: {
    marginRight: spacing.xs,
  },
  serviceHoursText: {
    flex: 1,
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  backButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  headerAvatar: {
    marginRight: spacing.sm,
  },
  headerTitleCol: {
    flex: 1,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: typography.size.base,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  headerSubtitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    marginTop: 2,
  },
  chatContainer: {
    flex: 1,
    backgroundColor: bento.surface,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    flexGrow: 1,
  },
  threadAlert: {
    marginBottom: spacing.lg,
  },
  emptyMessagesBox: {
    padding: spacing.xl,
    alignItems: "center",
  },
  emptyMessagesText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    textAlign: "center",
    lineHeight: typography.lineHeight.sm,
  },
  bubbleRow: {
    flexDirection: "row",
    marginBottom: spacing.md,
  },
  bubbleRowMy: {
    justifyContent: "flex-end",
  },
  bubbleRowPartner: {
    justifyContent: "flex-start",
  },
  bubbleCard: {
    maxWidth: "80%",
    borderRadius: radius.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  // Geometri Bubble Pesan Sendiri: bento.obsidian dengan teks bento.obsidianForeground
  bubbleCardMy: {
    backgroundColor: bento.obsidian,
    borderBottomRightRadius: radius.sm,
  },
  // Geometri Bubble Lawan Bicara: bento.iceBlue dengan teks shadcn.foreground
  bubbleCardPartner: {
    backgroundColor: bento.iceBlue,
    borderBottomLeftRadius: radius.sm,
  },
  senderNameText: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
    marginBottom: 2,
  },
  messageText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.regular,
    lineHeight: typography.lineHeight.sm + 2,
  },
  messageTextMy: {
    color: bento.obsidianForeground,
  },
  messageTextPartner: {
    color: shadcn.foreground,
  },
  bubbleFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
    gap: 4,
  },
  messageTimeText: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    fontVariant: ["tabular-nums"],
  },
  messageTimeTextMy: {
    color: bento.obsidianMuted,
  },
  messageTimeTextPartner: {
    color: bento.pastelMutedText,
  },
  checkIcon: {
    marginLeft: 2,
  },

  // Quick Reply Chips + Composer Bawah Rounded Pill Rapi
  composerSection: {
    backgroundColor: shadcn.background,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
  },
  quickReplyStrip: {
    flexGrow: 0,
  },
  quickReplyContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: 10,
    paddingBottom: 4,
  },
  quickReplyChip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    justifyContent: "center",
    alignItems: "center",
  },
  sendErrorWrap: {
    paddingTop: spacing.xs,
  },
  sendErrorAlert: {
    marginBottom: 0,
  },
  quickReplyChipText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
  },
  composerBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 14,
    backgroundColor: shadcn.background,
    gap: spacing.sm,
  },
  composerInputCol: {
    flex: 1,
  },
  inputContainer: {
    marginBottom: 0,
  },
  inputWrapperPill: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
  },
  inputField: {
    minHeight: touchTarget.minHeight,
    paddingVertical: 8,
  },
  sendButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
  },
  readOnlyAdminSection: {
    backgroundColor: shadcn.background,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
  },
  readOnlyAdminBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  readOnlyAdminIcon: {
    marginRight: 2,
  },
  readOnlyAdminText: {
    flex: 1,
    fontSize: typography.size.sm,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
    lineHeight: typography.lineHeight.sm,
  },
});
