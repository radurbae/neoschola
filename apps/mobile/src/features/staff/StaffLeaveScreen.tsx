import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Linking,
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

function formatWibDate(raw?: string | null, opts?: { includeYear?: boolean; withTime?: boolean }): string {
  const date = parseWibDate(raw);
  if (!date) return raw || "-";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    ...(opts?.includeYear !== false ? { year: "numeric" } : {}),
  }).format(date);
  if (!opts?.withTime) return datePart;
  const timePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart}, ${timePart} WIB`;
}

export function StaffLeaveScreen() {
  const router = useRouter();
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
      setErrorMessage(
        err?.message || "Gagal memuat pengajuan izin siswa. Silakan coba kembali."
      );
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
        review_notes: "Pengajuan izin telah disetujui pihak sekolah.",
      });
      setFeedbackBanner({
        variant: "info",
        title: "Disetujui",
        description: `Pengajuan izin ${request.student_name || "siswa"} telah disetujui.`,
      });
      await fetchLeaveRequests(true);
    } catch (err: any) {
      setFeedbackBanner({
        variant: "destructive",
        title: "Kendala",
        description:
          err?.message || "Gagal menyetujui pengajuan izin. Silakan coba lagi.",
      });
    } finally {
      setApprovingId(null);
    }
  };

  const handleOpenRejectSheet = (request: LeaveRequest) => {
    setRejectTarget(request);
    setRejectNotes("Mohon maaf, pengajuan izin belum dapat disetujui.");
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
        title: "Ditolak",
        description: `Pengajuan izin ${rejectTarget.student_name || "siswa"} telah ditolak.`,
      });
      handleCloseRejectSheet();
      await fetchLeaveRequests(true);
    } catch (err: any) {
      setRejectError(
        err?.message || "Gagal menolak pengajuan izin. Silakan coba lagi."
      );
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleOpenAttachment = (url: string) => {
    if (!isAllowedAttachmentRef(url)) {
      setFeedbackBanner({
        variant: "warning",
        title: "Lampiran",
        description: "Lampiran tidak valid atau tidak dapat dibuka.",
      });
      return;
    }
    if (url.startsWith("/api/attachments/")) {
      setPreviewAttachmentUrl(url);
      return;
    }
    Linking.openURL(url).catch(() => {
      setFeedbackBanner({
        variant: "warning",
        title: "Lampiran",
        description: "Tautan lampiran tidak dapat dibuka pada perangkat ini.",
      });
    });
  };

  const pendingCount = items.filter((i) => i.status === LeaveStatus.PENDING).length;
  const approvedCount = items.filter((i) => i.status === LeaveStatus.APPROVED).length;
  const rejectedCount = items.filter((i) => i.status === LeaveStatus.REJECTED).length;

  const filteredItems = items.filter((item) => {
    if (filter === "ALL") return true;
    return item.status === filter;
  });

  const queueLabel =
    pendingCount > 0 ? `${pendingCount} perlu putusan` : "Antrean bersih";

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
                Pengajuan Izin
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Keputusan cepat izin sakit dan dispensasi siswa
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
                Pengajuan Izin
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Keputusan cepat izin sakit dan dispensasi siswa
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
              accessibilityLabel="Tutup pesan umpan balik"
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
              accessibilityLabel={`Antrean menunggu ${pendingCount}`}
            >
              <Text style={styles.summaryValue}>{pendingCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                Menunggu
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
              accessibilityLabel={`Izin disetujui ${approvedCount}`}
            >
              <Text style={styles.summaryValue}>{approvedCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                Disetujui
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
              accessibilityLabel={`Izin ditolak ${rejectedCount}`}
            >
              <Text style={styles.summaryValue}>{rejectedCount}</Text>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                Ditolak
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
              label="Menunggu"
              selected={filter === "PENDING"}
              onPress={() => setFilter("PENDING")}
              count={pendingCount}
              style={styles.filterChip}
              accessibilityLabel={`Filter pengajuan izin menunggu, ${pendingCount} berkas`}
            />
            <Chip
              label="Disetujui"
              selected={filter === "APPROVED"}
              onPress={() => setFilter("APPROVED")}
              count={approvedCount}
              style={styles.filterChip}
              accessibilityLabel={`Filter pengajuan izin disetujui, ${approvedCount} berkas`}
            />
            <Chip
              label="Ditolak"
              selected={filter === "REJECTED"}
              onPress={() => setFilter("REJECTED")}
              count={rejectedCount}
              style={styles.filterChip}
              accessibilityLabel={`Filter pengajuan izin ditolak, ${rejectedCount} berkas`}
            />
            <Chip
              label="Semua"
              selected={filter === "ALL"}
              onPress={() => setFilter("ALL")}
              count={items.length}
              style={styles.filterChip}
              accessibilityLabel={`Filter semua pengajuan izin, total ${items.length} berkas`}
            />
          </ScrollView>
        </View>

        {loading && !refreshing ? (
          <StateView type="loading" message="Memuat daftar pengajuan izin..." />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Izin"
            message={errorMessage}
            actionLabel="Coba Lagi"
            onAction={() => fetchLeaveRequests()}
          />
        ) : filteredItems.length === 0 ? (
          <StateView
            type="empty"
            title={
              filter === "PENDING"
                ? "Semua Izin Sudah Diproses"
                : "Tidak Ada Pengajuan"
            }
            message={
              filter === "PENDING"
                ? "Tidak ada permohonan izin baru yang menunggu tinjauan Anda saat ini."
                : `Tidak ada pengajuan izin dengan status ${
                    filter === "APPROVED"
                      ? "Disetujui"
                      : filter === "REJECTED"
                      ? "Ditolak"
                      : "Semua"
                  }.`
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

                const tglMulai = formatWibDate(request.start_date);
                const tglSelesai = formatWibDate(request.end_date);
                const periodeText =
                  request.start_date === request.end_date
                    ? tglMulai
                    : `${tglMulai} s.d. ${tglSelesai}`;

                const createdWib = request.created_at
                  ? formatWibDate(request.created_at, {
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
                        { label: "Diajukan" },
                        { label: "Ditinjau" },
                        {
                          label:
                            request.status === LeaveStatus.REJECTED
                              ? "Ditolak"
                              : "Disetujui",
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
                          name={request.student_name || "Siswa"}
                          size="sm"
                        />
                        <View style={styles.studentTextCol}>
                          <Text style={styles.studentName} numberOfLines={1}>
                            {request.student_name || "Peserta Didik"}
                          </Text>
                          <Text style={styles.studentMeta} numberOfLines={1}>
                            {request.class_name
                              ? `Kelas ${request.class_name}`
                              : "Peserta Didik"}
                            {request.guardian_name
                              ? ` · Wali: ${request.guardian_name}`
                              : ""}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.badgesCol}>
                        <Badge
                          label={isSakit ? "Sakit" : "Izin"}
                          variant={isSakit ? "warning" : "info"}
                        />
                        {!isPending && (
                          <Badge
                            label={
                              request.status === LeaveStatus.APPROVED
                                ? "Disetujui"
                                : "Ditolak"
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
                        accessibilityLabel={`Buka lampiran surat izin ${request.student_name || "siswa"}`}
                      >
                        <Ionicons
                          name="attach-outline"
                          size={16}
                          color={bento.iceBlueText}
                        />
                        <Text style={styles.attachmentLinkText} numberOfLines={1}>
                          Lihat Lampiran Pendukung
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
                            title="Tolak"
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
                            accessibilityLabel={`Tolak pengajuan izin ${request.student_name}`}
                            style={styles.rejectBtn}
                            textStyle={styles.rejectBtnText}
                          />
                          <Button
                            title={isApproving ? "Menyetujui..." : "Setujui"}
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
                            accessibilityLabel={`Setujui langsung pengajuan izin ${request.student_name}`}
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
          title="Tolak Pengajuan Izin"
          variant="floating"
        >
          {rejectTarget && (
            <View style={styles.sheetContent}>
              <View style={styles.sheetSummaryBox}>
                <View style={styles.sheetSummaryHeader}>
                  <Avatar name={rejectTarget.student_name || "Siswa"} size="sm" />
                  <View style={styles.sheetStudentInfo}>
                    <Text style={styles.sheetStudentName}>
                      {rejectTarget.student_name}
                    </Text>
                    <Text style={styles.sheetClassText}>
                      {rejectTarget.class_name
                        ? `Kelas ${rejectTarget.class_name}`
                        : "Siswa"}{" "}
                      · {rejectTarget.leave_type === LeaveType.SAKIT ? "Sakit" : "Izin"}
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
                  title="Kendala"
                  description={rejectError!}
                  style={styles.feedbackAlert}
                />
              )}

              <Label>Catatan Penolakan untuk Wali Murid</Label>
              <Input
                value={rejectNotes}
                onChangeText={setRejectNotes}
                placeholder="Tuliskan alasan singkat atau arahan tindak lanjut..."
                multiline
                numberOfLines={3}
                accessibilityLabel="Catatan penolakan izin"
              />

              <View style={styles.sheetButtonRow}>
                <Button
                  title="Batal"
                  variant="outline"
                  onPress={handleCloseRejectSheet}
                  disabled={submittingReject}
                  style={styles.sheetCancelBtn}
                />
                <Button
                  title={submittingReject ? "Memproses..." : "Konfirmasi Tolak"}
                  onPress={handleConfirmReject}
                  variant="destructive"
                  loading={submittingReject}
                  accessibilityLabel="Konfirmasi tolak pengajuan izin"
                  style={styles.sheetConfirmBtn}
                />
              </View>
            </View>
          )}
        </Sheet>
      </ScrollView>

      <AttachmentViewerModal
        url={previewAttachmentUrl}
        title="Lampiran Izin Siswa"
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
