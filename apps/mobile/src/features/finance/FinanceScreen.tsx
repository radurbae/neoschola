import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { formatRupiah } from "@neoschola/shared";
import type { Invoice, InvoiceStatus } from "@neoschola/shared";
import {
  Screen,
  DarkIconRow,
  Card,
  Badge,
  Chip,
  Button,
  Input,
  Label,
  Sheet,
  Alert,
  Separator,
  Avatar,
  StateView,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  MorphingCopyButton,
} from "../../components/ui";
import type { BadgeVariant } from "../../components/ui";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import { AttachmentPickerField } from "../../components/AttachmentPickerField";
import { AttachmentViewerModal } from "../../components/AttachmentViewerModal";
import {
  bento,
  breakpoints,
  layout,
  shadcn,
  spacing,
  radius,
  shapes,
  typography,
  touchTarget,
} from "../../theme/tokens";

type FinanceFilter = "SEMUA" | "PERLU_TINDAKAN" | "MENUNGGU" | "LUNAS";

const PAYMENT_METHODS = [
  { id: "TRANSFER_BANK", label: "Transfer Bank" },
  { id: "VIRTUAL_ACCOUNT", label: "Virtual Account" },
  { id: "QRIS_SANDBOX", label: "QRIS (Uji Coba)" },
];

const HARI_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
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
const BULAN_LENGKAP_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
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

function formatWibDate(
  dateStr: string,
  opts?: { includeDay?: boolean; shortMonth?: boolean }
): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;

  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const d = wib.getUTCDate();
  const m = opts?.shortMonth
    ? BULAN_PENDEK_ID[wib.getUTCMonth()]
    : BULAN_LENGKAP_ID[wib.getUTCMonth()];
  const y = wib.getUTCFullYear();

  if (opts?.includeDay) {
    return `${HARI_ID[wib.getUTCDay()]}, ${d} ${m} ${y}`;
  }
  return `${d} ${m} ${y}`;
}

function isActionableStatus(status: InvoiceStatus): boolean {
  return status === "OVERDUE" || status === "REJECTED" || status === "UNPAID";
}

function urgencyRank(status: InvoiceStatus): number {
  if (status === "OVERDUE") return 0;
  if (status === "REJECTED") return 1;
  if (status === "UNPAID") return 2;
  if (status === "WAITING_VERIFICATION") return 3;
  return 4;
}

export function FinanceScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const {
    school,
    students,
    activeStudentId,
    activeStudent,
    setActiveStudentId,
  } = useAuth();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<FinanceFilter>("SEMUA");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [childSheetOpen, setChildSheetOpen] = useState<boolean>(false);

  // Sheet Pembayaran Sandbox
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(
    null
  );
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<string>("TRANSFER_BANK");
  const [paymentRef, setPaymentRef] = useState<string>("");
  const [proofNote, setProofNote] = useState<string>("");
  const [paymentProofUrl, setPaymentProofUrl] = useState<string>("");
  const [submittingPayment, setSubmittingPayment] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Sheet Detail Menunggu Verifikasi & Kuitansi Digital
  const [waitingDetailInvoice, setWaitingDetailInvoice] =
    useState<Invoice | null>(null);
  const [receiptModalInvoice, setReceiptModalInvoice] = useState<Invoice | null>(
    null
  );
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(
    null
  );

  const fetchInvoices = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const res = await api.getInvoices({
          student_id: activeStudentId || undefined,
        });
        setInvoices(res.invoices || []);
      } catch (err: any) {
        setErrorMessage(
          err?.message || "Gagal memuat tagihan. Periksa koneksi internet Anda."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeStudentId]
  );

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      const rankDiff = urgencyRank(a.status) - urgencyRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      return a.due_date.localeCompare(b.due_date);
    });
  }, [invoices]);

  const actionableInvoices = useMemo(
    () => sortedInvoices.filter((item) => isActionableStatus(item.status)),
    [sortedInvoices]
  );

  const waitingInvoices = useMemo(
    () =>
      sortedInvoices.filter((item) => item.status === "WAITING_VERIFICATION"),
    [sortedInvoices]
  );

  const paidInvoices = useMemo(
    () => sortedInvoices.filter((item) => item.status === "PAID"),
    [sortedInvoices]
  );

  const totalUnpaidAmount = useMemo(
    () => actionableInvoices.reduce((sum, item) => sum + item.amount, 0),
    [actionableInvoices]
  );

  const mostUrgentInvoice = actionableInvoices[0] || null;

  const getStatusBadge = (
    status: InvoiceStatus
  ): { label: string; variant: BadgeVariant } => {
    switch (status) {
      case "OVERDUE":
        return { label: "Jatuh Tempo", variant: "destructive" };
      case "REJECTED":
        return { label: "Ditolak", variant: "destructive" };
      case "UNPAID":
        return { label: "Belum Dibayar", variant: "destructive" };
      case "WAITING_VERIFICATION":
        return { label: "Menunggu Verifikasi", variant: "warning" };
      case "PAID":
        return { label: "Lunas", variant: "success" };
      default:
        return { label: status, variant: "neutral" };
    }
  };

  const handleOpenPaymentModal = (invoice: Invoice) => {
    setPaymentModalInvoice(invoice);
    setSelectedPaymentMethod("TRANSFER_BANK");
    const randomRef = `REF-${Math.floor(100000 + Math.random() * 900000)}`;
    setPaymentRef(randomRef);
    setProofNote(
      `Pembayaran ${invoice.title} a.n. ${
        invoice.student_name || activeStudent?.full_name || "Siswa"
      }`
    );
    setPaymentProofUrl("");
    setPaymentError(null);
  };

  const handleSubmitPayment = async () => {
    if (!paymentModalInvoice) return;

    if (!paymentRef.trim() && !proofNote.trim() && !paymentProofUrl.trim()) {
      setPaymentError(
        "Mohon isi minimal nomor referensi atau catatan bukti pembayaran."
      );
      return;
    }

    setSubmittingPayment(true);
    setPaymentError(null);

    try {
      await api.submitPayment(paymentModalInvoice.id, {
        payment_method: selectedPaymentMethod,
        payment_ref: paymentRef.trim() || undefined,
        proof_note: proofNote.trim() || undefined,
        payment_proof_url: paymentProofUrl.trim() || undefined,
      });

      setPaymentModalInvoice(null);
      fetchInvoices(false);
    } catch (err: any) {
      setPaymentError(
        err?.message ||
          "Gagal mengirim konfirmasi pembayaran. Silakan coba lagi."
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const childDisplayLabel = activeStudent
    ? activeStudent.nickname || activeStudent.full_name
    : "";
  const childSubtitle = activeStudent
    ? `${activeStudent.full_name}${
        activeStudent.class_name ? ` · ${activeStudent.class_name}` : ""
      }`
    : "Tagihan dan kuitansi resmi sekolah";

  const handlePressChildPill = () => {
    if (students.length > 1) {
      setChildSheetOpen(true);
    }
  };

  const renderChildPill = () => {
    if (!activeStudent) return <View />;
    return (
      <SpringPressable
        onPress={handlePressChildPill}
        disabled={students.length <= 1}
        style={[
          styles.childHeaderPill,
          students.length > 1 && styles.childHeaderPillInteractive,
        ]}
        accessibilityRole={students.length > 1 ? "button" : "text"}
        accessibilityLabel={
          students.length > 1
            ? `Anak aktif ${childDisplayLabel}. Ketuk untuk mengganti anak.`
            : `Anak aktif ${childDisplayLabel}`
        }
      >
        <View style={styles.childHeaderDot}>
          <Text style={styles.childHeaderDotText}>
            {childDisplayLabel.slice(0, 1).toUpperCase() || "A"}
          </Text>
        </View>
        <Text style={styles.childHeaderText} numberOfLines={1}>
          {childDisplayLabel}
          {activeStudent?.class_name ? ` · ${activeStudent.class_name}` : ""}
        </Text>
        {students.length > 1 && (
          <Ionicons
            name="chevron-down"
            size={14}
            color={bento.pastelMutedText}
          />
        )}
      </SpringPressable>
    );
  };

  const renderInvoiceGroup = (
    groupTitle: string,
    groupCount: number,
    items: Invoice[],
    tone: "danger" | "warning" | "success"
  ) => {
    if (items.length === 0) return null;

    return (
      <View style={styles.groupSection}>
        <View style={styles.groupHeaderRow}>
          <Text style={styles.groupHeading}>{groupTitle}</Text>
          <Badge label={`${groupCount}`} variant={tone === "danger" ? "destructive" : tone === "warning" ? "warning" : "success"} />
        </View>

        <View style={styles.groupList}>
          {items.map((invoice) => {
            const statusBadge = getStatusBadge(invoice.status);
            const isPayable = isActionableStatus(invoice.status);
            const isPaid = invoice.status === "PAID";
            const isWaiting = invoice.status === "WAITING_VERIFICATION";

            return (
              <Card key={invoice.id} style={styles.invoiceCard}>
                <View style={styles.invoiceHeaderRow}>
                  <View style={styles.invoiceTitleCol}>
                    <Text style={styles.invoiceTitle} numberOfLines={2}>
                      {invoice.title}
                    </Text>
                    <Text style={styles.invoiceMeta} numberOfLines={1}>
                      {invoice.student_name || activeStudent?.full_name || "Siswa"} · Jatuh tempo {formatWibDate(invoice.due_date, { shortMonth: true })}
                    </Text>
                  </View>
                  <Badge
                    label={statusBadge.label}
                    variant={statusBadge.variant}
                  />
                </View>

                {Boolean(invoice.description) && (
                  <Text style={styles.invoiceDescription} numberOfLines={2}>
                    {invoice.description}
                  </Text>
                )}

                <Separator style={styles.cardSeparator} />

                <View style={styles.invoiceFooterRow}>
                  <View style={styles.invoiceAmountCol}>
                    <Text style={styles.invoiceAmountLabel}>Nominal</Text>
                    <Text style={styles.invoiceAmountValue}>
                      {formatRupiah(invoice.amount)}
                    </Text>
                  </View>

                  {isPayable && (
                    <Button
                      title="Bayar"
                      variant="default"
                      size="sm"
                      onPress={() => handleOpenPaymentModal(invoice)}
                      leftIcon={
                        <Ionicons
                          name="card-outline"
                          size={16}
                          color={shadcn.primaryForeground}
                        />
                      }
                      accessibilityLabel={`Bayar tagihan ${invoice.title} sejumlah ${formatRupiah(
                        invoice.amount
                      )}`}
                    />
                  )}

                  {isWaiting && (
                    <Button
                      title="Rincian Bukti"
                      variant="outline"
                      size="sm"
                      onPress={() => setWaitingDetailInvoice(invoice)}
                      leftIcon={
                        <Ionicons
                          name="time-outline"
                          size={16}
                          color={shadcn.foreground}
                        />
                      }
                      accessibilityLabel={`Lihat status verifikasi ${invoice.title}`}
                    />
                  )}

                  {isPaid && (
                    <Button
                      title="Kuitansi"
                      variant="outline"
                      size="sm"
                      onPress={() => setReceiptModalInvoice(invoice)}
                      leftIcon={
                        <Ionicons
                          name="receipt-outline"
                          size={16}
                          color={shadcn.foreground}
                        />
                      }
                      accessibilityLabel={`Buka kuitansi resmi untuk ${invoice.title}`}
                    />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      </View>
    );
  };

  const hasVisibleInFilter =
    selectedFilter === "SEMUA"
      ? invoices.length > 0
      : selectedFilter === "PERLU_TINDAKAN"
      ? actionableInvoices.length > 0
      : selectedFilter === "MENUNGGU"
      ? waitingInvoices.length > 0
      : paidInvoices.length > 0;

  return (
    <Screen
      scroll={false}
      headerShown={false}
      style={[styles.screen, isTablet && styles.screenDesktop]}
    >
      <ScrollView
        style={[styles.screenScroll, isTablet && styles.screenScrollDesktop]}
        contentContainerStyle={[
          styles.screenScrollContent,
          isTablet && styles.screenScrollContentTablet,
          {
            paddingHorizontal: responsiveHorizontalPadding,
            paddingTop: isTablet ? 16 : 8,
            paddingBottom: isTablet
              ? layout.scrollBottomPad
              : layout.mobileDockClearance,
            gap: layout.bentoGap,
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        bounces={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchInvoices(true)}
            tintColor={shadcn.primary}
            colors={[shadcn.primary]}
          />
        }
      >
        {/* Header Responsif */}
        <View style={styles.headerContainer}>
          {isTablet ? (
            <View style={styles.headerTopRow}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Keuangan
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {childSubtitle}
                </Text>
              </View>
              <View style={styles.headerUtilityGroup}>
                {renderChildPill()}
              </View>
            </View>
          ) : (
            <View style={styles.headerMobileStack}>
              <View style={styles.headerMobileUtilityBar}>
                {renderChildPill()}
              </View>
              <View style={styles.headerMobileTitleBlock}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Keuangan
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {childSubtitle}
                </Text>
              </View>
            </View>
          )}
        </View>

        {loading ? (
          <StateView type="loading" message="Memuat daftar tagihan..." />
        ) : errorMessage ? (
          <StateView
            type="error"
            title="Gagal Memuat Tagihan"
            message={errorMessage}
            actionLabel="Muat Ulang"
            onAction={() => fetchInvoices(false)}
          />
        ) : (
          <View
            style={[
              styles.mainGrid,
              isTablet ? styles.mainGridTablet : styles.mainGridMobile,
            ]}
          >
            {/* Kolom Kiri: Decision Hero + Ringkasan Status */}
            <View
              style={isTablet ? styles.leftTabletCol : styles.mobileFullCol}
            >
              <StaggerItem index={0} style={styles.leftColumnStack}>
                {mostUrgentInvoice ? (
                  <View
                    style={[
                      styles.obsidianHeroCard,
                      isTablet && styles.heroCardTablet,
                    ]}
                  >
                    <View style={styles.obsidianTopRow}>
                      <View style={styles.obsidianBadge}>
                        <Ionicons
                          name="alert-circle"
                          size={14}
                          color={bento.obsidian}
                        />
                        <Text style={styles.obsidianBadgeText}>
                          Perlu Dibayar
                        </Text>
                      </View>
                      <Text style={styles.obsidianCountText}>
                        {actionableInvoices.length} tagihan
                      </Text>
                    </View>

                    <Text style={styles.obsidianAmount}>
                      {formatRupiah(totalUnpaidAmount)}
                    </Text>

                    <Text style={styles.obsidianDesc}>
                      Prioritas terdekat: {mostUrgentInvoice.title} · Jatuh
                      tempo{" "}
                      {formatWibDate(mostUrgentInvoice.due_date, {
                        shortMonth: true,
                      })}
                    </Text>

                    <SpringPressable
                      onPress={() => handleOpenPaymentModal(mostUrgentInvoice)}
                      style={styles.obsidianPrimaryBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Bayar sekarang ${mostUrgentInvoice.title}`}
                    >
                      <Ionicons
                        name="card-outline"
                        size={17}
                        color={bento.obsidian}
                      />
                      <Text style={styles.obsidianPrimaryBtnText}>
                        Bayar Sekarang
                      </Text>
                    </SpringPressable>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.calmPaidCard,
                      isTablet && styles.heroCardTablet,
                      waitingInvoices.length > 0 && {
                        backgroundColor: bento.butter,
                      },
                    ]}
                  >
                    <View style={styles.calmPaidHeader}>
                      <View style={styles.calmPaidIcon}>
                        <Ionicons
                          name={
                            waitingInvoices.length > 0
                              ? "time-outline"
                              : "checkmark-circle"
                          }
                          size={22}
                          color={
                            waitingInvoices.length > 0
                              ? bento.butterText
                              : bento.mintText
                          }
                        />
                      </View>
                      <Badge
                        label={
                          waitingInvoices.length > 0
                            ? "Dalam Proses"
                            : "Status Tenang"
                        }
                        variant={
                          waitingInvoices.length > 0 ? "warning" : "success"
                        }
                      />
                    </View>
                    <Text style={styles.calmPaidTitle}>
                      {waitingInvoices.length > 0
                        ? "Menunggu Verifikasi TU"
                        : "Semua Tagihan Lunas"}
                    </Text>
                    <Text
                      style={[
                        styles.calmPaidDesc,
                        waitingInvoices.length > 0 && {
                          color: bento.butterText,
                        },
                      ]}
                    >
                      {waitingInvoices.length > 0
                        ? `Tidak ada tagihan tertunggak. ${waitingInvoices.length} pembayaran sedang menunggu verifikasi Tata Usaha.`
                        : "Seluruh kewajiban pembayaran untuk anak terpilih sudah selesai."}
                    </Text>
                  </View>
                )}

                {/* 2 Kartu Ringkasan Status Seimbang */}
                <View style={styles.summaryRow}>
                  <SpringPressable
                    onPress={() => setSelectedFilter("MENUNGGU")}
                    style={[
                      styles.summaryTile,
                      isTablet && styles.summaryTileTablet,
                      { backgroundColor: bento.butter },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter menunggu verifikasi: ${waitingInvoices.length} tagihan`}
                  >
                    <View style={styles.summaryTileTop}>
                      <Text
                        style={[
                          styles.summaryTileLabel,
                          { color: bento.butterText },
                        ]}
                        numberOfLines={1}
                      >
                        Menunggu Verifikasi
                      </Text>
                      <Ionicons
                        name="time-outline"
                        size={16}
                        color={bento.butterText}
                      />
                    </View>
                    <Text style={styles.summaryTileValue}>
                      {waitingInvoices.length}
                    </Text>
                    <Text
                      style={[
                        styles.summaryTileSub,
                        { color: bento.butterText },
                      ]}
                      numberOfLines={1}
                    >
                      Dalam proses TU
                    </Text>
                  </SpringPressable>

                  <SpringPressable
                    onPress={() => setSelectedFilter("LUNAS")}
                    style={[
                      styles.summaryTile,
                      isTablet && styles.summaryTileTablet,
                      { backgroundColor: bento.mint },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter riwayat lunas: ${paidInvoices.length} tagihan`}
                  >
                    <View style={styles.summaryTileTop}>
                      <Text
                        style={[
                          styles.summaryTileLabel,
                          { color: bento.mintText },
                        ]}
                        numberOfLines={1}
                      >
                        Riwayat Lunas
                      </Text>
                      <Ionicons
                        name="receipt-outline"
                        size={16}
                        color={bento.mintText}
                      />
                    </View>
                    <Text style={styles.summaryTileValue}>
                      {paidInvoices.length}
                    </Text>
                    <Text
                      style={[
                        styles.summaryTileSub,
                        { color: bento.mintText },
                      ]}
                      numberOfLines={1}
                    >
                      Kuitansi tersedia
                    </Text>
                  </SpringPressable>
                </View>
              </StaggerItem>
            </View>

            {/* Kolom Kanan: Filter + Daftar Tagihan Dikelompokkan */}
            <View
              style={isTablet ? styles.rightTabletCol : styles.mobileFullCol}
            >
              <StaggerItem index={1} style={styles.listSectionStack}>
                <View
                  style={[
                    styles.filterSection,
                    !isTablet && {
                      marginHorizontal: -responsiveHorizontalPadding,
                    },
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
                      styles.filterScroll,
                      !isTablet && {
                        paddingHorizontal: responsiveHorizontalPadding,
                      },
                    ]}
                  >
                    <Chip
                      label="Semua"
                      count={invoices.length}
                      selected={selectedFilter === "SEMUA"}
                      onPress={() => setSelectedFilter("SEMUA")}
                      accessibilityLabel={`Semua tagihan, ${invoices.length} tagihan`}
                    />
                    <Chip
                      label="Perlu Tindakan"
                      count={actionableInvoices.length}
                      selected={selectedFilter === "PERLU_TINDAKAN"}
                      onPress={() => setSelectedFilter("PERLU_TINDAKAN")}
                      accessibilityLabel={`Perlu tindakan, ${actionableInvoices.length} tagihan`}
                    />
                    <Chip
                      label="Menunggu Verifikasi"
                      count={waitingInvoices.length}
                      selected={selectedFilter === "MENUNGGU"}
                      onPress={() => setSelectedFilter("MENUNGGU")}
                      accessibilityLabel={`Menunggu verifikasi, ${waitingInvoices.length} tagihan`}
                    />
                    <Chip
                      label="Lunas"
                      count={paidInvoices.length}
                      selected={selectedFilter === "LUNAS"}
                      onPress={() => setSelectedFilter("LUNAS")}
                      accessibilityLabel={`Lunas, ${paidInvoices.length} tagihan`}
                    />
                  </ScrollView>
                </View>

                {!hasVisibleInFilter ? (
                  <StateView
                    type="empty"
                    title="Tidak Ada Tagihan"
                    message="Tidak ditemukan tagihan untuk kelompok yang dipilih."
                    actionLabel="Segarkan Data"
                    onAction={() => fetchInvoices(false)}
                  />
                ) : (
                  <FadeSlideView
                    transitionKey={selectedFilter}
                    offsetY={8}
                    style={styles.groupedContainer}
                  >
                    {(selectedFilter === "SEMUA" ||
                      selectedFilter === "PERLU_TINDAKAN") &&
                      renderInvoiceGroup(
                        "Perlu Tindakan",
                        actionableInvoices.length,
                        actionableInvoices,
                        "danger"
                      )}

                    {(selectedFilter === "SEMUA" ||
                      selectedFilter === "MENUNGGU") &&
                      renderInvoiceGroup(
                        "Menunggu Verifikasi",
                        waitingInvoices.length,
                        waitingInvoices,
                        "warning"
                      )}

                    {(selectedFilter === "SEMUA" ||
                      selectedFilter === "LUNAS") &&
                      renderInvoiceGroup(
                        "Riwayat Lunas",
                        paidInvoices.length,
                        paidInvoices,
                        "success"
                      )}
                  </FadeSlideView>
                )}
              </StaggerItem>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Sheet Pemilih Anak */}
      <Sheet
        visible={childSheetOpen}
        onClose={() => setChildSheetOpen(false)}
        title="Pilih Anak"
      >
        <View style={styles.childSheetList}>
          {students.map((student) => {
            const isSelected = student.id === activeStudentId;
            return (
              <SpringPressable
                key={student.id}
                onPress={() => {
                  setActiveStudentId(student.id);
                  setChildSheetOpen(false);
                }}
                style={[
                  styles.childSheetItem,
                  isSelected && styles.childSheetItemSelected,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Pilih ${student.full_name}`}
              >
                <Avatar name={student.full_name} size="sm" />
                <View style={styles.childSheetInfo}>
                  <Text style={styles.childSheetName}>{student.full_name}</Text>
                  <Text style={styles.childSheetMeta}>
                    {student.class_name || "Siswa"} · NIS {student.nis}
                  </Text>
                </View>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={bento.obsidian}
                  />
                )}
              </SpringPressable>
            );
          })}
        </View>
      </Sheet>

      {/* Sheet Konfirmasi Pembayaran */}
      <Sheet
        visible={Boolean(paymentModalInvoice)}
        onClose={() => setPaymentModalInvoice(null)}
        title="Konfirmasi Pembayaran (Uji Coba)"
        variant="floating"
      >
        {paymentModalInvoice && (
          <View style={styles.sheetBody}>
            <View style={styles.paymentSummaryCard}>
              <Text style={styles.paymentSummaryLabel}>
                Total Yang Harus Dibayar
              </Text>
              <Text style={styles.paymentSummaryAmount}>
                {formatRupiah(paymentModalInvoice.amount)}
              </Text>
              <Text style={styles.paymentSummaryTitle}>
                {paymentModalInvoice.title} ·{" "}
                {paymentModalInvoice.student_name || activeStudent?.full_name}
              </Text>
            </View>

            <Separator style={styles.sheetSeparator} />

            <View style={styles.formSection}>
              <Label required>Metode Pembayaran</Label>
              <View style={styles.paymentMethodChips}>
                {PAYMENT_METHODS.map((method) => (
                  <Chip
                    key={method.id}
                    label={method.label}
                    selected={selectedPaymentMethod === method.id}
                    onPress={() => setSelectedPaymentMethod(method.id)}
                    accessibilityLabel={`Pilih metode ${method.label}`}
                  />
                ))}
              </View>
            </View>

            <View style={styles.bankInfoBox}>
              <Text style={styles.bankInfoTitle}>Rekening Tujuan Resmi</Text>
              <View style={styles.bankInfoNumberRow}>
                <Text style={styles.bankInfoNumber}>
                  {school.bank_name} · {school.bank_account_no}
                </Text>
                <MorphingCopyButton
                  value={school.bank_account_no}
                  compact
                  accessibilityLabel="Salin nomor rekening tujuan"
                />
              </View>
              <Text style={styles.bankInfoName}>
                a.n. {school.bank_account_holder}
              </Text>
            </View>

            <Separator style={styles.sheetSeparator} />

            <View style={styles.formGroup}>
              <Label required>Nomor Referensi Transfer / Transaksi</Label>
              <Input
                placeholder="Contoh: REF-892184 / No Struk"
                value={paymentRef}
                onChangeText={setPaymentRef}
                accessibilityLabel="Input nomor referensi transfer"
              />
            </View>

            <View style={styles.formGroup}>
              <Label>Catatan Pembayaran</Label>
              <Input
                placeholder="Contoh: Transfer via m-banking a.n. Budi Santoso"
                value={proofNote}
                onChangeText={setProofNote}
                accessibilityLabel="Input catatan bukti bayar"
              />
            </View>

            <AttachmentPickerField
              label="Foto / PDF Bukti Transfer (Opsional)"
              kind="PAYMENT"
              studentId={paymentModalInvoice.student_id}
              value={paymentProofUrl}
              onChange={setPaymentProofUrl}
              onPreviewPress={(url) => setPreviewAttachmentUrl(url)}
              urlPlaceholder="https://bukti-transfer.demo/foto.jpg"
              helperText="Format JPG, PNG, WebP, atau PDF maks 5 MB. Data lokasi foto dihapus otomatis."
            />

            {Boolean(paymentError) && (
              <Alert
                variant="destructive"
                title="Kendala Pembayaran"
                description={paymentError || ""}
                style={styles.formAlert}
              />
            )}

            <Separator style={styles.sheetSeparator} />

            <View style={styles.sheetActionButtons}>
              <Button
                title="Kirim Konfirmasi Pembayaran"
                variant="default"
                loading={submittingPayment}
                onPress={handleSubmitPayment}
                leftIcon={
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={20}
                    color={shadcn.primaryForeground}
                  />
                }
                accessibilityLabel="Kirim konfirmasi pembayaran sekarang"
              />
              <Button
                title="Batal"
                variant="outline"
                onPress={() => setPaymentModalInvoice(null)}
                accessibilityLabel="Batal konfirmasi pembayaran"
              />
            </View>
          </View>
        )}
      </Sheet>

      {/* Pop-up Card Detail Menunggu Verifikasi */}
      <Sheet
        visible={Boolean(waitingDetailInvoice)}
        onClose={() => setWaitingDetailInvoice(null)}
        title="Rincian Bukti Pembayaran"
        variant="floating"
      >
        {waitingDetailInvoice && (
          <View style={styles.sheetBody}>
            <Alert
              variant="warning"
              title="Menunggu Verifikasi Tata Usaha"
              description="Bukti pembayaran Anda sudah diterima dan sedang diperiksa oleh staf Tata Usaha."
              style={styles.formAlert}
            />

            <View style={styles.receiptGrid}>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Tagihan</Text>
                <Text style={styles.receiptFieldValue}>
                  {waitingDetailInvoice.title}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />
              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Nominal</Text>
                <Text style={[styles.receiptFieldValue, styles.receiptAmount]}>
                  {formatRupiah(waitingDetailInvoice.amount)}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />
              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Metode</Text>
                <Text style={styles.receiptFieldValue}>
                  {waitingDetailInvoice.payment_method || "Transfer Bank"}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />
              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Referensi</Text>
                <View style={styles.receiptValueWithCopy}>
                  <Text style={styles.receiptFieldValueInline}>
                    {waitingDetailInvoice.payment_ref || "-"}
                  </Text>
                  {Boolean(waitingDetailInvoice.payment_ref) && (
                    <MorphingCopyButton
                      value={waitingDetailInvoice.payment_ref!}
                      compact
                      accessibilityLabel="Salin nomor referensi pembayaran"
                    />
                  )}
                </View>
              </View>
              {Boolean(waitingDetailInvoice.proof_note) && (
                <>
                  <Separator style={styles.rowSeparator} />
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptFieldLabel}>Catatan</Text>
                    <Text style={styles.receiptFieldValue}>
                      {waitingDetailInvoice.proof_note}
                    </Text>
                  </View>
                </>
              )}
              {Boolean(waitingDetailInvoice.payment_proof_url) && (
                <>
                  <Separator style={styles.rowSeparator} />
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptFieldLabel}>Bukti Foto/PDF</Text>
                    <Button
                      title="Lihat Lampiran"
                      variant="outline"
                      size="sm"
                      onPress={() =>
                        setPreviewAttachmentUrl(
                          waitingDetailInvoice.payment_proof_url!
                        )
                      }
                      accessibilityLabel="Lihat lampiran bukti transfer"
                    />
                  </View>
                </>
              )}
            </View>

            <View style={styles.waitingActionWrap}>
              <Button
                title="Tutup"
                variant="outline"
                onPress={() => setWaitingDetailInvoice(null)}
                accessibilityLabel="Tutup detail bukti pembayaran"
              />
            </View>
          </View>
        )}
      </Sheet>

      {/* Pop-up Card Kuitansi Digital Resmi */}
      <Sheet
        visible={Boolean(receiptModalInvoice)}
        onClose={() => setReceiptModalInvoice(null)}
        title="Kuitansi Digital Resmi"
        variant="floating"
      >
        {receiptModalInvoice && (
          <View style={styles.receiptContainer}>
            <View style={styles.receiptHeader}>
              <View style={styles.schoolBadgeSmall}>
                <Ionicons
                  name="school-outline"
                  size={18}
                  color={shadcn.foreground}
                />
                <Text style={styles.schoolBadgeText}>
                  {school.school_name}
                </Text>
              </View>
              <Text style={styles.receiptMainTitle}>
                BUKTI PEMBAYARAN RESMI
              </Text>
              <View style={styles.receiptNoRow}>
                <Text style={styles.receiptNo}>
                  No:{" "}
                  {receiptModalInvoice.receipt_no ||
                    `KWT-${receiptModalInvoice.id.slice(-6).toUpperCase()}`}
                </Text>
                <MorphingCopyButton
                  value={
                    receiptModalInvoice.receipt_no ||
                    `KWT-${receiptModalInvoice.id.slice(-6).toUpperCase()}`
                  }
                  compact
                  accessibilityLabel="Salin nomor kuitansi"
                />
              </View>
              <View style={styles.statusPaidBadge}>
                <Badge label="LUNAS & TERVERIFIKASI" variant="success" />
              </View>
            </View>

            <Separator style={styles.receiptSeparator} />

            <View style={styles.receiptGrid}>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Nama Siswa</Text>
                <Text style={styles.receiptFieldValue}>
                  {receiptModalInvoice.student_name ||
                    activeStudent?.full_name ||
                    "-"}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Kelas</Text>
                <Text style={styles.receiptFieldValue}>
                  {receiptModalInvoice.class_name ||
                    activeStudent?.class_name ||
                    "Kelas"}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Uraian Pembayaran</Text>
                <Text style={styles.receiptFieldValue}>
                  {receiptModalInvoice.title}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Jumlah Dibayar</Text>
                <Text style={[styles.receiptFieldValue, styles.receiptAmount]}>
                  {formatRupiah(receiptModalInvoice.amount)}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Metode Pembayaran</Text>
                <Text style={styles.receiptFieldValue}>
                  {receiptModalInvoice.payment_method || "Transfer Bank"}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Nomor Referensi</Text>
                <View style={styles.receiptValueWithCopy}>
                  <Text style={styles.receiptFieldValueInline}>
                    {receiptModalInvoice.payment_ref || "-"}
                  </Text>
                  {Boolean(receiptModalInvoice.payment_ref) && (
                    <MorphingCopyButton
                      value={receiptModalInvoice.payment_ref!}
                      compact
                      accessibilityLabel="Salin nomor referensi pembayaran"
                    />
                  )}
                </View>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>
                  Tanggal Verifikasi (WIB)
                </Text>
                <Text style={styles.receiptFieldValue}>
                  {formatWibDate(
                    receiptModalInvoice.verified_at ||
                      receiptModalInvoice.paid_at ||
                      receiptModalInvoice.created_at,
                    { includeDay: true }
                  )}
                </Text>
              </View>
              <Separator style={styles.rowSeparator} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptFieldLabel}>Petugas Verifikator</Text>
                <Text style={styles.receiptFieldValue}>
                  {receiptModalInvoice.verified_by || "Admin Tata Usaha"}
                </Text>
              </View>
            </View>

            <Separator style={styles.receiptSeparator} />

            <Alert
              variant="default"
              title="Keabsahan Dokumen"
              description={school.receipt_footer_note}
              icon={
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color={shadcn.foreground}
                />
              }
              style={styles.receiptAlert}
            />

            <Button
              title="Tutup Kuitansi"
              variant="outline"
              onPress={() => setReceiptModalInvoice(null)}
              accessibilityLabel="Tutup kuitansi digital"
            />
          </View>
        )}
      </Sheet>

      <AttachmentViewerModal
        url={previewAttachmentUrl}
        title="Bukti Pembayaran SPP"
        onClose={() => setPreviewAttachmentUrl(null)}
      />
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
  screenScroll: {
    flex: 1,
    backgroundColor: bento.surface,
  },
  screenScrollDesktop: {
    backgroundColor: bento.warmCanvas,
  },
  screenScrollContent: {
    flexGrow: 1,
  },
  screenScrollContentTablet: {
    width: "100%",
    maxWidth: 960,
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
    gap: 16,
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
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  childHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    borderWidth: 1,
    borderColor: shadcn.border,
    gap: 6,
    maxWidth: 210,
    minWidth: 0,
  },
  childHeaderPillInteractive: {
    backgroundColor: bento.surface,
  },
  childHeaderDot: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
    justifyContent: "center",
  },
  childHeaderDotText: {
    fontSize: 12,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
  },
  childHeaderText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    flexShrink: 1,
  },
  mainGrid: {
    gap: layout.bentoGap,
  },
  mainGridTablet: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
  },
  mainGridMobile: {
    flexDirection: "column",
  },
  leftTabletCol: {
    flex: 1,
    minWidth: 0,
  },
  rightTabletCol: {
    flex: 1.35,
    minWidth: 0,
  },
  mobileFullCol: {
    width: "100%",
  },
  leftColumnStack: {
    gap: layout.bentoGap,
  },
  heroCardTablet: {
    padding: 20,
  },
  obsidianHeroCard: {
    backgroundColor: bento.obsidian,
    borderRadius: radius.xxl,
    padding: layout.heroPadding,
    gap: spacing.sm,
    overflow: "hidden",
  },
  obsidianTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  obsidianBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: bento.creamBadge,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  obsidianBadgeText: {
    fontSize: 12,
    fontFamily: typography.family.semibold,
    color: bento.obsidian,
  },
  obsidianCountText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.obsidianMuted,
    fontVariant: ["tabular-nums"],
  },
  obsidianAmount: {
    fontSize: typography.size.xxxl,
    fontFamily: typography.family.bold,
    color: bento.obsidianForeground,
    fontVariant: ["tabular-nums"],
    letterSpacing: typography.tracking.tight,
    marginTop: 2,
  },
  obsidianDesc: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.obsidianMuted,
  },
  obsidianPrimaryBtn: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: spacing.lg,
    marginTop: 4,
  },
  obsidianPrimaryBtnText: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    color: bento.obsidian,
  },
  calmPaidCard: {
    backgroundColor: bento.mint,
    borderRadius: radius.xxl,
    padding: layout.heroPadding,
    gap: spacing.sm,
    overflow: "hidden",
  },
  calmPaidHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  calmPaidIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  calmPaidTitle: {
    fontSize: typography.size.xl,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  calmPaidDesc: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: bento.mintText,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
  },
  summaryTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 112,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    justifyContent: "space-between",
    overflow: "hidden",
    gap: 4,
  },
  summaryTileTablet: {
    minHeight: 96,
    padding: 16,
  },
  summaryTileTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  summaryTileLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    flexShrink: 1,
  },
  summaryTileValue: {
    fontSize: typography.size.xxl,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  summaryTileSub: {
    fontSize: 12,
    fontFamily: typography.family.medium,
  },
  listSectionStack: {
    gap: layout.bentoGap,
  },
  filterSection: {
    alignSelf: "stretch",
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  groupedContainer: {
    gap: layout.sectionGap,
  },
  groupSection: {
    gap: spacing.sm,
  },
  groupHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  groupHeading: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    letterSpacing: typography.tracking.snug,
  },
  groupList: {
    gap: spacing.md,
  },
  invoiceCard: {
    borderRadius: radius.xxl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.card,
    minWidth: 0,
    overflow: "hidden",
  },
  invoiceHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  invoiceTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  invoiceTitle: {
    fontSize: typography.size.base,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  invoiceMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    fontVariant: ["tabular-nums"],
  },
  invoiceDescription: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    marginTop: spacing.xs,
    lineHeight: typography.lineHeight.xs,
  },
  cardSeparator: {
    marginVertical: spacing.md,
  },
  invoiceFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  invoiceAmountCol: {
    flex: 1,
    minWidth: 0,
  },
  invoiceAmountLabel: {
    fontSize: 12,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    fontVariant: ["tabular-nums"],
  },
  invoiceAmountValue: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  childSheetList: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  childSheetItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: touchTarget.minHeight + 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
  },
  childSheetItemSelected: {
    borderColor: bento.obsidian,
    backgroundColor: bento.pillSurface,
  },
  childSheetInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  childSheetName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  childSheetMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  sheetBody: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  paymentSummaryCard: {
    backgroundColor: bento.iceBlue,
    borderRadius: shapes.inset,
    padding: spacing.lg,
    alignItems: "center",
    gap: 4,
  },
  paymentSummaryLabel: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.medium,
    color: bento.pastelMutedText,
  },
  paymentSummaryAmount: {
    fontSize: typography.size.xxl,
    lineHeight: typography.lineHeight.xxl,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
    letterSpacing: typography.tracking.tight,
  },
  paymentSummaryTitle: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
    textAlign: "center",
  },
  sheetSeparator: {
    marginVertical: spacing.xs,
  },
  formSection: {
    gap: spacing.xs,
  },
  paymentMethodChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  bankInfoBox: {
    backgroundColor: bento.pillSurface,
    borderRadius: shapes.inset,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.lg,
    gap: 6,
  },
  bankInfoTitle: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  bankInfoNumberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  bankInfoNumber: {
    fontSize: typography.size.base,
    lineHeight: typography.lineHeight.base,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  bankInfoName: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  formGroup: {
    gap: spacing.xs,
  },
  formAlert: {
    marginBottom: 0,
  },
  sheetActionButtons: {
    gap: spacing.sm,
  },
  waitingActionWrap: {
    marginTop: spacing.xs,
  },
  receiptContainer: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  receiptHeader: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  schoolBadgeSmall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  schoolBadgeText: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  receiptMainTitle: {
    fontSize: typography.size.base,
    lineHeight: typography.lineHeight.base,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    letterSpacing: 0.4,
  },
  receiptNoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  receiptNo: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  statusPaidBadge: {
    marginTop: spacing.xs,
  },
  receiptSeparator: {
    marginVertical: spacing.xs,
  },
  receiptGrid: {
    backgroundColor: shadcn.card,
    borderRadius: shapes.inset,
    borderWidth: 1,
    borderColor: shadcn.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  receiptRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 40,
  },
  rowSeparator: {
    marginVertical: 2,
  },
  receiptFieldLabel: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    flex: 0.9,
  },
  receiptFieldValue: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
    flex: 1.3,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  receiptValueWithCopy: {
    flex: 1.3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  receiptFieldValueInline: {
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    fontFamily: typography.family.medium,
    color: shadcn.foreground,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  receiptAmount: {
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  receiptAlert: {
    marginBottom: 0,
  },
});

export default FinanceScreen;
