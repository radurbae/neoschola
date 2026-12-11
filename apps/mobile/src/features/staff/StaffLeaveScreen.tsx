import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  isAllowedAttachmentRef,
} from "@neoschola/shared";
import { useRouter } from "expo-router";
import {
  Card,
  Chip,
  Badge,
  Button,
  StepTrack,
  Input,
  Label,
  StateView,
  Sheet,
  Alert,
  Avatar,
  Separator,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
} from "../../components/ui";
import { useAuth } from "../../store/auth";
import { useI18n } from "../../i18n";
import type { Language } from "../../i18n/types";
import * as api from "../../lib/api";
import { AttachmentViewerModal } from "../../components/AttachmentViewerModal";
import {
  bento,
  breakpoints,
  layout,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
  shapes,
} from "../../theme/tokens";

type LeaveFilter = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

function parseWibDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00+07:00`
    : trimmed;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function formatWibDate(
  raw?: string | null,
  language: Language = "id",
  opts?: { includeYear?: boolean; withTime?: boolean }
): string {
  const date = parseWibDate(raw);
  if (!date) return raw || "-";
  const locale = language === "id" ? "id-ID" : "en-GB";
  const datePart = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    ...(opts?.includeYear !== false ? { year: "numeric" } : {}),
  }).format(date);
  if (!opts?.withTime) return datePart;
  const timePart = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart}, ${timePart} WIB`;
}

export function StaffLeaveScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;
  const { user } = useAuth();

  const [items, setItems] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState<LeaveFilter>("PENDING");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LeaveRequest | null>(null);
  const [rejectNotes, setRejectNotes] = useState<string>("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(
    null
  );
  const [submittingReject, setSubmittingReject] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    variant: "info" | "destructive" | "warning";
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    if (!feedbackBanner || feedbackBanner.variant !== "info") return;
    const timer = setTimeout(() => setFeedbackBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [feedbackBanner]);

  const fetchLeaveRequests = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      const res = await api.getLeaveRequests();
      setItems(res.items || []);
    } catch (err: any) {
      setErrorMessage(err?.message || t("leave.error.load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchLeaveRequests();
  }, [user, fetchLeaveRequests]);

  const handleQuickApprove = async (request: LeaveRequest) => {
    if (approvingId || submittingReject) return;
    setApprovingId(request.id);
    setFeedbackBanner(null);
    try {
      await api.reviewLeaveRequest(request.id, {
        status: "APPROVED",
        review_notes: t("leave.defaultApproveNote"),
      });
      setFeedbackBanner({
        variant: "info",
        title: t("leave.feedback.approvedTitle"),
        description: t("leave.feedback.approvedDesc", {
          name: request.student_name || t("leave.studentFallback"),
        }),
      });
      await fetchLeaveRequests(true);
    } catch (err: any) {
      setFeedbackBanner({
        variant: "destructive",
        title: t("leave.feedback.problem"),
        description: err?.message || t("leave.error.approve"),
      });
    } finally {
      setApprovingId(null);
    }
  };

  const handleOpenRejectSheet = (request: LeaveRequest) => {
    setRejectTarget(request);
    setRejectNotes(t("leave.defaultRejectNote"));
    setRejectError(null);
  };

  const handleCloseRejectSheet = () => {
    setRejectTarget(null);
    setRejectNotes("");
    setRejectError(null);
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setSubmittingReject(true);
    setRejectError(null);
    try {
      await api.reviewLeaveRequest(rejectTarget.id, {
        status: "REJECTED",
        review_notes: rejectNotes.trim() || undefined,
      });
      setFeedbackBanner({
        variant: "info",
        title: t("leave.feedback.rejectedTitle"),
        description: t("leave.feedback.rejectedDesc", {
          name: rejectTarget.student_name || t("leave.studentFallback"),
        }),
      });
      handleCloseRejectSheet();
      await fetchLeaveRequests(true);
    } catch (err: any) {
      setRejectError(err?.message || t("leave.error.reject"));
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleOpenAttachment = (url: string) => {
    if (!isAllowedAttachmentRef(url)) {
      setFeedbackBanner({
        variant: "warning",
        title: t("leave.attachmentSection"),
        description: t("leave.attachmentInvalid"),
      });
      return;
    }
    setPreviewAttachmentUrl(url);
  };

  const pendingCount = items.filter((i) => i.status === LeaveStatus.PENDING).length;
  const approvedCount = items.filter((i) => i.status === LeaveStatus.APPROVED).length;
  const rejectedCount = items.filter((i) => i.status === LeaveStatus.REJECTED).length;

  const filteredItems = items.filter((item) => {
    if (filter === "ALL") return true;
    return item.status === filter;
  });

  const queueLabel =
    pendingCount > 0
      ? t("leave.queuePending", { count: pendingCount })
      : t("leave.queueClear");

  return (
    <View style={[styles.container, isTablet && styles.containerDesktop]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: responsiveHorizontalPadding,
            paddingTop: isTablet ? 16 : 8,
            gap: layout.bentoGap,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
          },
          isTablet && styles.scrollContentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchLeaveRequests(true)}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        {/* Header Responsif */}
        {isTablet ? (
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("leave.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t("leave.subtitle")}
              </Text>
            </View>

            <View style={styles.headerUtilityGroup}>
              <View
                style={[
                  styles.queuePill,
                  pendingCount > 0 ? styles.queuePillActive : styles.queuePillClear,
                ]}
              >
                <View
                  style={[
                    styles.queueDot,
                    {
                      backgroundColor:
                        pendingCount > 0 ? bento.butterText : bento.mintText,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.queuePillText,
                    {
                      color:
                        pendingCount > 0 ? bento.butterText : bento.mintText,
                    },
                  ]}
                >
                  {queueLabel}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.headerMobileStack}>
            <View style={styles.headerMobileUtilityBar}>
              <View
                style={[
                  styles.queuePill,
                  pendingCount > 0 ? styles.queuePillActive : styles.queuePillClear,
                ]}
              >
                <View
                  style={[
                    styles.queueDot,
                    {
                      backgroundColor:
                        pendingCount > 0 ? bento.butterText : bento.mintText,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.queuePillText,
                    {
                      color:
                        pendingCount > 0 ? bento.butterText : bento.mintText,
                    },
                  ]}
                >
                  {queueLabel}
                </Text>
              </View>
            </View>

            <View style={styles.headerMobileTitleBlock}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {t("leave.title")}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {t("leave.subtitle")}
              </Text>
            </View>
          </View>
        )}

        {Boolean(feedbackBanner) && (
          <View accessibilityLiveRegion="polite" style={styles.feedbackBannerWrap}>
            <Alert
              variant={feedbackBanner!.variant}
              title={feedbackBanner!.title}
              description={feedbackBanner!.description}
              style={styles.feedbackAlert}
            />
            <SpringPressable
              onPress={() => setFeedbackBanner(null)}
              style={styles.feedbackCloseBtn}
              accessibilityRole="button"
              accessibilityLabel={t("leave.closeFeedback")}
            >
              <Ionicons name="close" size={18} color={shadcn.mutedForeground} />
            </SpringPressable>
          </View>
        )}

        {/* Ringkasan Antrean Tenang */}
        <StaggerItem index={0}>
          <View style={[styles.summaryStrip, isTablet && styles.summaryStripTablet]}>
            <SpringPressable
              onPress={() => setFilter("PENDING")}
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellWarning,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("leave.summary.pendingA11y", {
                count: pendingCount,
              })}
            >
              <Text style={styles.summaryValue}>{pendingCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("leave.summary.pending")}
              </Text>
            </SpringPressable>

            <SpringPressable
              onPress={() => setFilter("APPROVED")}
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellSuccess,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("leave.summary.approvedA11y", {
                count: approvedCount,
              })}
            >
              <Text style={styles.summaryValue}>{approvedCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("leave.summary.approved")}
              </Text>
            </SpringPressable>

            <SpringPressable
              onPress={() => setFilter("REJECTED")}
              style={[
                styles.summaryCell,
                isTablet && styles.summaryCellTablet,
                styles.summaryCellNeutral,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("leave.summary.rejectedA11y", {
                count: rejectedCount,
              })}
            >
              <Text style={styles.summaryValue}>{rejectedCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {t("leave.summary.rejected")}
              </Text>
            </SpringPressable>
          </View>
        </StaggerItem>

        {/* Filter Chips */}
        <View
          style={[
            styles.filterSection,
            !isTablet && { marginHorizontal: -responsiveHorizontalPadding },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            decelerationRate="normal"
            bounces={true}
            style={styles.filterScrollView}
            contentContainerStyle={[
              styles.filterRow,
              !isTablet && { paddingHorizontal: responsiveHorizontalPadding },
            ]}
          >
            <Chip
              label={t("leave.summary.pending")}
              selected={filter === "PENDING"}
              onPress={() => setFilter("PENDING")}
              count={pendingCount}
              style={styles.filterChip}
              accessibilityLabel={t("leave.filter.pendingA11y", {
                count: pendingCount,
              })}
            />
            <Chip
              label={t("leave.summary.approved")}
              selected={filter === "APPROVED"}
              onPress={() => setFilter("APPROVED")}
              count={approvedCount}
              style={styles.filterChip}
              accessibilityLabel={t("leave.filter.approvedA11y", {
                count: approvedCount,
              })}
            />
            <Chip
              label={t("leave.summary.rejected")}
              selected={filter === "REJECTED"}
              onPress={() => setFilter("REJECTED")}
              count={rejectedCount}
              style={styles.filterChip}
              accessibilityLabel={t("leave.filter.rejectedA11y", {
                count: rejectedCount,
              })}
            />
            <Chip
              label={t("leave.filter.all")}
              selected={filter === "ALL"}
              onPress={() => setFilter("ALL")}
              count={items.length}
              style={styles.filterChip}
              accessibilityLabel={t("leave.filter.allA11y", {
                count: items.length,
              })}
            />
          </ScrollView>
        </View>

        {loading && !refreshing ? (
          <StateView type="loading" message={t("leave.loading")} />
        ) : errorMessage ? (
          <StateView
            type="error"
            title={t("leave.error.title")}
            message={errorMessage}
            actionLabel={t("leave.retry")}
            onAction={() => fetchLeaveRequests()}
          />
        ) : filteredItems.length === 0 ? (
          <StateView
            type="empty"
            title={
              filter === "PENDING"
                ? t("leave.empty.processed")
                : t("leave.empty.none")
            }
            message={
              filter === "PENDING"
                ? t("leave.empty.processedBody")
                : t("leave.empty.statusBody", {
                    status:
                      filter === "APPROVED"
                        ? t("leave.status.approved")
                        : filter === "REJECTED"
                        ? t("leave.status.rejected")
                        : t("leave.filter.all"),
                  })
            }
          />
        ) : (
          <StaggerItem index={1}>
            <FadeSlideView
              transitionKey={filter}
              offsetY={8}
              style={isTablet ? styles.requestsGridTablet : styles.requestsList}
            >
              {filteredItems.map((request) => {
                const isPending = request.status === LeaveStatus.PENDING;
                const isSakit = request.leave_type === LeaveType.SAKIT;
                const isApproving = approvingId === request.id;

                const tglMulai = formatWibDate(request.start_date, language);
                const tglSelesai = formatWibDate(request.end_date, language);
                const periodeText =
                  request.start_date === request.end_date
                    ? tglMulai
                    : t("leave.period.range", {
                        start: tglMulai,
                        end: tglSelesai,
                      });

                const createdWib = request.created_at
                  ? formatWibDate(request.created_at, language, {
                      includeYear: false,
                      withTime: true,
                    })
                  : null;

                return (
                  <Card
                    key={request.id}
                    style={[
                      isPending ? styles.requestCardPending : styles.requestCardSettled,
                      isTablet && styles.requestCardTablet,
                    ]}
                  >
                    <StepTrack
                      steps={[
                        { label: t("leave.step.submitted") },
                        { label: t("leave.step.reviewed") },
                        {
                          label:
                            request.status === LeaveStatus.REJECTED
                              ? t("leave.status.rejected")
                              : t("leave.status.approved"),
                        },
                      ]}
                      currentStep={isPending ? 1 : 2}
                      tone={
                        isPending
                          ? "warning"
                          : request.status === LeaveStatus.REJECTED
                            ? "danger"
                            : "success"
                      }
                      style={{ marginBottom: 12 }}
                    />
                    {/* Header Siswa + Kelas + Jenis Izin */}
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.studentIdentityCol}>
                        <Avatar
                          name={
                            request.student_name || t("leave.studentFallback")
                          }
                          size="sm"
                        />
                        <View style={styles.studentTextCol}>
                          <Text style={styles.studentName} numberOfLines={1}>
                            {request.student_name || t("leave.learnerFallback")}
                          </Text>
                          <Text style={styles.studentMeta} numberOfLines={1}>
                            {request.class_name
                              ? t("leave.class", {
                                  className: request.class_name,
                                })
                              : t("leave.learnerFallback")}
                            {request.guardian_name
                              ? ` ${t("leave.guardian", {
                                  name: request.guardian_name,
                                })}`
                              : ""}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.badgesCol}>
                        <Badge
                          label={
                            isSakit ? t("leave.type.sick") : t("leave.type.leave")
                          }
                          variant={isSakit ? "warning" : "info"}
                        />
                        {!isPending && (
                          <Badge
                            label={
                              request.status === LeaveStatus.APPROVED
                                ? t("leave.status.approved")
                                : t("leave.status.rejected")
                            }
                            variant={
                              request.status === LeaveStatus.APPROVED
                                ? "success"
                                : "danger"
                            }
                          />
                        )}
                      </View>
                    </View>

                    {/* Rentang Tanggal WIB */}
                    <View style={styles.datePillRow}>
                      <Ionicons
                        name="calendar-outline"
                        size={15}
                        color={shadcn.foreground}
                      />
                      <Text style={styles.dateRangeText} numberOfLines={1}>
                        {periodeText}
                      </Text>
                      {Boolean(createdWib) && (
                        <Text style={styles.createdTimeText} numberOfLines={1}>
                          · {createdWib}
                        </Text>
                      )}
                    </View>

                    {/* Alasan Lengkap */}
                    <View
                      style={[
                        styles.reasonBox,
                        !isPending && styles.reasonBoxSettled,
                      ]}
                    >
                      <Text style={styles.reasonText}>{request.reason}</Text>
                    </View>

                    {/* Lampiran jika ada */}
                    {Boolean(request.attachment_url) && (
                      <SpringPressable
                        onPress={() =>
                          handleOpenAttachment(request.attachment_url!)
                        }
                        style={styles.attachmentLinkBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t("leave.attachmentA11y", {
                          name:
                            request.student_name || t("leave.studentFallback"),
                        })}
                      >
                        <Ionicons
                          name="attach-outline"
                          size={16}
                          color={bento.iceBlueText}
                        />
                        <Text style={styles.attachmentLinkText} numberOfLines={1}>
                          {t("leave.attachment")}
                        </Text>
                        <Ionicons
                          name="open-outline"
                          size={14}
                          color={bento.iceBlueText}
                        />
                      </SpringPressable>
                    )}

                    {/* Item Selesai: Ringkasan Tenang */}
                    {!isPending && Boolean(request.review_notes) && (
                      <View style={styles.settledNoteRow}>
                        <Ionicons
                          name={
                            request.status === LeaveStatus.APPROVED
                              ? "checkmark-circle-outline"
                              : "close-circle-outline"
                          }
                          size={15}
                          color={
                            request.status === LeaveStatus.APPROVED
                              ? shadcn.status.success.text
                              : shadcn.status.danger.text
                          }
                        />
                        <Text style={styles.settledNoteText} numberOfLines={2}>
                          {request.review_notes}
                        </Text>
                      </View>
                    )}

                    {/* Item Menunggu: 2 Tombol 1-Tap Sejajar */}
                    {isPending && (
                      <>
                        <Separator style={styles.actionsSeparator} />
                        <View
                          style={[
                            styles.actionsRow,
                            isTablet && styles.actionsRowDesktop,
                          ]}
                        >
                          <Button
                            title={t("leave.reject")}
                            variant="outline"
                            size="default"
                            disabled={Boolean(approvingId) || submittingReject}
                            onPress={() => handleOpenRejectSheet(request)}
                            leftIcon={
                              <Ionicons
                                name="close-circle-outline"
                                size={18}
                                color={shadcn.status.danger.text}
                              />
                            }
                            accessibilityLabel={t("leave.rejectA11y", {
                              name: request.student_name ?? "",
                            })}
                            style={styles.rejectBtn}
                            textStyle={styles.rejectBtnText}
                          />
                          <Button
                            title={
                              isApproving
                                ? t("leave.approving")
                                : t("leave.approve")
                            }
                            variant="default"
                            size="default"
                            loading={isApproving}
                            disabled={
                              (Boolean(approvingId) && !isApproving) ||
                              submittingReject
                            }
                            onPress={() => handleQuickApprove(request)}
                            leftIcon={
                              <Ionicons
                                name="checkmark-circle-outline"
                                size={18}
                                color={shadcn.primaryForeground}
                              />
                            }
                            accessibilityLabel={t("leave.approveA11y", {
                              name: request.student_name ?? "",
                            })}
                            style={styles.approveBtn}
                          />
                        </View>
                      </>
                    )}
                  </Card>
                );
              })}
            </FadeSlideView>
          </StaggerItem>
        )}

        {/* Sheet Konfirmasi & Catatan Penolakan */}
        <Sheet
          visible={Boolean(rejectTarget)}
          onClose={handleCloseRejectSheet}
          title={t("leave.sheet.title")}
          variant="floating"
        >
          {rejectTarget && (
            <View style={styles.sheetContent}>
              <View style={styles.sheetSummaryBox}>
                <View style={styles.sheetSummaryHeader}>
                  <Avatar
                    name={rejectTarget.student_name || t("leave.studentFallback")}
                    size="sm"
                  />
                  <View style={styles.sheetStudentInfo}>
                    <Text style={styles.sheetStudentName}>
                      {rejectTarget.student_name}
                    </Text>
                    <Text style={styles.sheetClassText}>
                      {rejectTarget.class_name
                        ? t("leave.class", {
                            className: rejectTarget.class_name,
                          })
                        : t("leave.studentFallback")}{" "}
                      ·{" "}
                      {rejectTarget.leave_type === LeaveType.SAKIT
                        ? t("leave.type.sick")
                        : t("leave.type.leave")}
                    </Text>
                  </View>
                </View>
                <Separator style={styles.sheetSummarySeparator} />
                <Text style={styles.sheetReasonText}>
                  "{rejectTarget.reason}"
                </Text>
              </View>

              {Boolean(rejectError) && (
                <Alert
                  variant="destructive"
                  title={t("leave.feedback.problem")}
                  description={rejectError!}
                  style={styles.feedbackAlert}
                />
              )}

              <Label>{t("leave.sheet.noteLabel")}</Label>
              <Input
                value={rejectNotes}
                onChangeText={setRejectNotes}
                placeholder={t("leave.sheet.notePlaceholder")}
                multiline
                numberOfLines={3}
                accessibilityLabel={t("leave.sheet.noteA11y")}
              />

              <View style={styles.sheetButtonRow}>
                <Button
                  title={t("leave.sheet.cancel")}
                  variant="outline"
                  onPress={handleCloseRejectSheet}
                  disabled={submittingReject}
                  style={styles.sheetCancelBtn}
                />
                <Button
                  title={
                    submittingReject
                      ? t("leave.sheet.processing")
                      : t("leave.sheet.confirm")
                  }
                  onPress={handleConfirmReject}
                  variant="destructive"
                  loading={submittingReject}
                  accessibilityLabel={t("leave.sheet.confirmA11y")}
                  style={styles.sheetConfirmBtn}
                />
              </View>
            </View>
          )}
        </Sheet>
      </ScrollView>

      <AttachmentViewerModal
        url={previewAttachmentUrl}
        title={t("leave.attachmentTitle")}
        onClose={() => setPreviewAttachmentUrl(null)}
      />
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
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 920,
    alignSelf: "center",
  },
  feedbackBannerWrap: {
    position: "relative",
  },
  feedbackAlert: {
    marginBottom: 0,
    paddingRight: touchTarget.minWidth + 4,
  },
  feedbackCloseBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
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
  queuePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
  },
  queuePillActive: {
    backgroundColor: bento.butter,
  },
  queuePillClear: {
    backgroundColor: bento.mint,
  },
  queueDot: {
    width: 7,
    height: 7,
    borderRadius: shapes.micro,
  },
  queuePillText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
  },
  summaryStrip: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  summaryStripTablet: {
    gap: 14,
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minHeight,
    overflow: "hidden",
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  summaryCellTablet: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  summaryCellWarning: {
    backgroundColor: bento.butter,
  },
  summaryCellSuccess: {
    backgroundColor: bento.mint,
  },
  summaryCellNeutral: {
    backgroundColor: bento.pillSurface,
  },
  summaryValue: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  summaryLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  filterSection: {
    alignSelf: "stretch",
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filterChip: {
    minWidth: 104,
  },
  requestsList: {
    gap: spacing.lg,
  },
  requestsGridTablet: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: layout.bentoGap,
  },
  requestCardPending: {
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    backgroundColor: shadcn.card,
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.sm,
  },
  requestCardSettled: {
    borderRadius: radius.xxl,
    padding: spacing.lg,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.xs,
  },
  requestCardTablet: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 260,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  studentIdentityCol: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  studentTextCol: {
    flex: 1,
    minWidth: 0,
  },
  studentName: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
  },
  studentMeta: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
    marginTop: 1,
  },
  badgesCol: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: spacing.xs,
  },
  datePillRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  dateRangeText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  createdTimeText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  reasonBox: {
    backgroundColor: shadcn.secondary,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  reasonBoxSettled: {
    backgroundColor: shadcn.background,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.sm,
  },
  reasonText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
    lineHeight: 20,
  },
  attachmentLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: bento.iceBlue,
  },
  attachmentLinkText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
  settledNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  settledNoteText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  actionsSeparator: {
    marginVertical: spacing.xs,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  actionsRowDesktop: {
    width: "100%",
    maxWidth: 340,
  },
  rejectBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderColor: shadcn.status.danger.border,
  },
  rejectBtnText: {
    color: shadcn.status.danger.text,
    fontFamily: typography.family.semibold,
  },
  approveBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  sheetContent: {
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  sheetSummaryBox: {
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xl,
    padding: spacing.md,
  },
  sheetSummaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sheetStudentInfo: {
    flex: 1,
    minWidth: 0,
  },
  sheetStudentName: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  sheetClassText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
  sheetSummarySeparator: {
    marginVertical: spacing.sm,
  },
  sheetReasonText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
    fontStyle: "italic",
    lineHeight: 18,
  },
  sheetButtonRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sheetCancelBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
  },
  sheetConfirmBtn: {
    flex: 1.5,
    minHeight: touchTarget.minHeight,
  },
});
