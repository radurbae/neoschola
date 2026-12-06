import React, { useState, useEffect, useCallback, useMemo } from "react";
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
  Role,
  Invoice,
  InvoiceStatus,
  Assignment,
  GradeNote,
  Student,
  AssessmentType,
  ASSESSMENT_TYPE_LABELS,
  buildSubjectReportSummary,
  formatRupiah,
  isAllowedAttachmentRef,
} from "@neoschola/shared";
import { useRouter } from "expo-router";
import {
  PastelStatCard,
  Card,
  Chip,
  Badge,
  Button,
  Input,
  Label,
  StateView,
  Sheet,
  Alert,
  Tabs,
  Separator,
  SpringPressable,
  FadeSlideView,
  StaggerItem,
  MorphingCopyButton,
} from "../../components/ui";
import { ReportCardPreviewSheet } from "../../components/ReportCardPreviewSheet";
import { AttachmentViewerModal } from "../../components/AttachmentViewerModal";
import { BulkInvoiceSheet } from "./BulkInvoiceSheet";
import type { ReportCardPdfData } from "../../lib/reportCardPdf";
import { useAuth } from "../../store/auth";
import * as api from "../../lib/api";
import {
  downloadBinaryFile,
  formatYearMonthId,
  shiftYearMonth,
} from "../../lib/excelFile";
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

type InvoiceFilter = "WAITING" | "UNPAID" | "PAID" | "ALL";
type TeacherAcademicMode = "ASSIGNMENTS" | "GRADES";

function getWibNow(): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + 7 * 3600000);
}

function getWibDateOffsetStr(daysOffset: number): string {
  const wib = getWibNow();
  wib.setDate(wib.getDate() + daysOffset);
  const y = wib.getFullYear();
  const m = String(wib.getMonth() + 1).padStart(2, "0");
  const d = String(wib.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWibNextMonthTenthStr(): string {
  const wib = getWibNow();
  const nextMonth = new Date(wib.getFullYear(), wib.getMonth() + 1, 10);
  const y = nextMonth.getFullYear();
  const m = String(nextMonth.getMonth() + 1).padStart(2, "0");
  const d = String(nextMonth.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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

function formatWibDate(raw?: string | null, opts?: { withTime?: boolean }): string {
  const date = parseWibDate(raw);
  if (!date) return raw || "-";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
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

function getDueUrgencyMeta(dueDateStr: string): {
  label: string;
  tone: "danger" | "warning" | "info" | "neutral";
  progressRatio: number;
} {
  const todayStr = getWibDateOffsetStr(0);
  const dueOnly = dueDateStr.slice(0, 10);
  const todayMs = Date.parse(`${todayStr}T00:00:00+07:00`);
  const dueMs = Date.parse(`${dueOnly}T00:00:00+07:00`);
  if (isNaN(todayMs) || isNaN(dueMs)) {
    return { label: "Aktif", tone: "info", progressRatio: 0.5 };
  }
  const diffDays = Math.round((dueMs - todayMs) / 86400000);
  if (diffDays < 0) {
    return { label: "Lewat tenggat", tone: "danger", progressRatio: 1 };
  }
  if (diffDays === 0) {
    return { label: "Tenggat hari ini", tone: "warning", progressRatio: 0.9 };
  }
  if (diffDays <= 3) {
    return { label: `Sisa ${diffDays} hari`, tone: "warning", progressRatio: 0.7 };
  }
  return { label: `${diffDays} hari lagi`, tone: "info", progressRatio: 0.35 };
}

export function StaffFinanceOrAcademicScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const { user, classes } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const [students, setStudents] = useState<Student[]>([]);

  // State Admin Keuangan
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("WAITING");
  const [invoicesLoading, setInvoicesLoading] = useState<boolean>(true);
  const [invoicesRefreshing, setInvoicesRefreshing] = useState<boolean>(false);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);

  const [proofSheetInvoice, setProofSheetInvoice] = useState<Invoice | null>(null);
  const [proofActionError, setProofActionError] = useState<string | null>(null);
  const [rejectInvoiceTarget, setRejectInvoiceTarget] = useState<Invoice | null>(null);
  const [rejectInvoiceNotes, setRejectInvoiceNotes] = useState<string>("");
  const [rejectInvoiceError, setRejectInvoiceError] = useState<string | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<{
    receiptNo: string;
    studentName: string;
    amount: number;
  } | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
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

  const [invoiceModalVisible, setInvoiceModalVisible] = useState<boolean>(false);
  const [selectedStudentForInvoice, setSelectedStudentForInvoice] = useState<string>("");
  const [invoiceTitle, setInvoiceTitle] = useState<string>("");
  const [invoiceDescription, setInvoiceDescription] = useState<string>("");
  const [invoiceAmountStr, setInvoiceAmountStr] = useState<string>("");
  const [invoiceDueDate, setInvoiceDueDate] = useState<string>("");
  const [invoiceFormError, setInvoiceFormError] = useState<string | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState<boolean>(false);
  const [exportFinanceSheetOpen, setExportFinanceSheetOpen] =
    useState<boolean>(false);
  const [bulkInvoiceSheetOpen, setBulkInvoiceSheetOpen] =
    useState<boolean>(false);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(
    null
  );
  const [exportFinanceUseMonth, setExportFinanceUseMonth] =
    useState<boolean>(false);
  const [exportFinanceMonth, setExportFinanceMonth] = useState<string>(() =>
    getWibDateOffsetStr(0).slice(0, 7)
  );
  const [exportFinanceStatus, setExportFinanceStatus] = useState<
    "" | InvoiceStatus
  >("");
  const [exportingFinance, setExportingFinance] = useState<boolean>(false);
  const [exportFinanceError, setExportFinanceError] = useState<string | null>(
    null
  );
  const [exportFinanceSuccess, setExportFinanceSuccess] = useState<
    string | null
  >(null);

  // State Guru Akademik
  const classOptions = useMemo(() => {
    const base =
      classes && classes.length > 0
        ? classes.map((c) => ({ id: c.id, name: c.name }))
        : [{ id: "cls_4a", name: "Kelas 4A" }];
    return [{ id: "ALL", name: "Semua Kelas" }, ...base];
  }, [classes]);

  const [selectedClassFilter, setSelectedClassFilter] = useState<string>("ALL");
  const [teacherMode, setTeacherMode] = useState<TeacherAcademicMode>("ASSIGNMENTS");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState<boolean>(true);
  const [assignmentsRefreshing, setAssignmentsRefreshing] = useState<boolean>(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [deleteAssignmentTarget, setDeleteAssignmentTarget] =
    useState<Assignment | null>(null);
  const [deletingAssignment, setDeletingAssignment] = useState<boolean>(false);
  const [deleteAssignmentError, setDeleteAssignmentError] = useState<string | null>(
    null
  );

  const [assignmentModalVisible, setAssignmentModalVisible] = useState<boolean>(false);
  const [assignmentTitle, setAssignmentTitle] = useState<string>("");
  const [assignmentSubject, setAssignmentSubject] = useState<string>("");
  const [assignmentDescription, setAssignmentDescription] = useState<string>("");
  const [assignmentDueDate, setAssignmentDueDate] = useState<string>("");
  const [assignmentClassId, setAssignmentClassId] = useState<string>("");
  const [assignmentFormError, setAssignmentFormError] = useState<string | null>(null);
  const [creatingAssignment, setCreatingAssignment] = useState<boolean>(false);

  const [selectedStudentForGrade, setSelectedStudentForGrade] = useState<string>("");
  const [grades, setGrades] = useState<GradeNote[]>([]);
  const [gradeTypeFilter, setGradeTypeFilter] = useState<"ALL" | AssessmentType>("ALL");
  const [reportSheetOpen, setReportSheetOpen] = useState<boolean>(false);
  const [gradesLoading, setGradesLoading] = useState<boolean>(false);
  const [gradeModalVisible, setGradeModalVisible] = useState<boolean>(false);
  const [gradeAssessmentType, setGradeAssessmentType] = useState<AssessmentType>(
    AssessmentType.UH
  );
  const [gradeAssessmentTitle, setGradeAssessmentTitle] = useState<string>("");
  const [gradeSubject, setGradeSubject] = useState<string>("");
  const [gradeSemester, setGradeSemester] = useState<number>(1);
  const [gradeAcademicYear, setGradeAcademicYear] = useState<string>("2026/2027");
  const [gradeScoreStr, setGradeScoreStr] = useState<string>("");
  const [gradeNotes, setGradeNotes] = useState<string>("");
  const [gradeFormError, setGradeFormError] = useState<string | null>(null);
  const [creatingGrade, setCreatingGrade] = useState<boolean>(false);

  const loadStudents = useCallback(async () => {
    try {
      const res = await api.getStudents();
      const st = res.students || [];
      setStudents(st);
      if (st.length > 0) {
        setSelectedStudentForInvoice((prev) => prev || st[0].id);
        setSelectedStudentForGrade((prev) => prev || st[0].id);
      }
    } catch (err: any) {
      setFeedbackBanner({
        variant: "destructive",
        title: "Kendala Memuat Siswa",
        description:
          err?.message || "Gagal memuat daftar siswa. Silakan coba kembali.",
      });
    }
  }, []);

  const loadInvoices = useCallback(async (isRefresh = false) => {
    if (isRefresh) setInvoicesRefreshing(true);
    else setInvoicesLoading(true);
    setInvoicesError(null);

    try {
      const res = await api.getInvoices();
      setInvoices(res.invoices || []);
    } catch (err: any) {
      setInvoicesError(err?.message || "Gagal memuat daftar tagihan. Silakan coba kembali.");
    } finally {
      setInvoicesLoading(false);
      setInvoicesRefreshing(false);
    }
  }, []);

  const loadAssignments = useCallback(async (isRefresh = false) => {
    if (isRefresh) setAssignmentsRefreshing(true);
    else setAssignmentsLoading(true);
    setAssignmentsError(null);

    try {
      const res = await api.getAssignments();
      setAssignments(res.assignments || []);
    } catch (err: any) {
      setAssignmentsError(err?.message || "Gagal memuat daftar tugas kelas.");
    } finally {
      setAssignmentsLoading(false);
      setAssignmentsRefreshing(false);
    }
  }, []);

  const loadGradesForStudent = useCallback(async (studentId: string) => {
    if (!studentId) return;
    setGradesLoading(true);
    try {
      const res = await api.getGrades({ student_id: studentId });
      setGrades(res.grades || []);
    } catch (err: any) {
      setGrades([]);
      setFeedbackBanner({
        variant: "destructive",
        title: "Kendala Memuat Nilai",
        description:
          err?.message || "Gagal memuat daftar nilai siswa. Silakan coba kembali.",
      });
    } finally {
      setGradesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadStudents();
    if (isAdmin) {
      loadInvoices();
    } else {
      loadAssignments();
    }
  }, [user, isAdmin, loadStudents, loadInvoices, loadAssignments]);

  const classFilteredStudents = useMemo(() => {
    if (selectedClassFilter === "ALL") return students;
    return students.filter((s) => s.class_id === selectedClassFilter);
  }, [students, selectedClassFilter]);

  useEffect(() => {
    if (isAdmin) return;
    if (classFilteredStudents.length === 0) {
      if (selectedStudentForGrade) setSelectedStudentForGrade("");
      setGrades([]);
      return;
    }
    const stillValid = classFilteredStudents.some((s) => s.id === selectedStudentForGrade);
    if (!stillValid) {
      setSelectedStudentForGrade(classFilteredStudents[0].id);
    }
  }, [isAdmin, classFilteredStudents, selectedStudentForGrade]);

  useEffect(() => {
    if (!isAdmin && selectedStudentForGrade) {
      loadGradesForStudent(selectedStudentForGrade);
    }
  }, [isAdmin, selectedStudentForGrade, loadGradesForStudent]);

  // Handler Admin Keuangan
  const handleVerifyPaid = async (inv: Invoice) => {
    setActionLoadingId(inv.id);
    setProofActionError(null);
    try {
      const res = await api.verifyInvoice(inv.id, {
        status: "PAID",
        notes: "Pembayaran telah diverifikasi sah oleh Admin Tata Usaha.",
      });

      const receiptNo = res.invoice?.receipt_no || `KWT-${Date.now().toString().slice(-6)}`;
      setProofSheetInvoice(null);
      setVerifiedReceipt({
        receiptNo,
        studentName: inv.student_name || "Peserta Didik",
        amount: inv.amount,
      });

      await loadInvoices(true);
    } catch (err: any) {
      const msg = err?.message || "Gagal memverifikasi pembayaran.";
      if (proofSheetInvoice) {
        setProofActionError(msg);
      } else {
        setFeedbackBanner({
          variant: "destructive",
          title: "Kendala",
          description: msg,
        });
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const executeRejectPayment = async () => {
    if (!rejectInvoiceTarget) return;
    const inv = rejectInvoiceTarget;
    setActionLoadingId(inv.id);
    setRejectInvoiceError(null);
    try {
      await api.verifyInvoice(inv.id, {
        status: "REJECTED",
        notes:
          rejectInvoiceNotes.trim() ||
          "Bukti pembayaran tidak sesuai atau tidak dapat diverifikasi.",
      });
      setRejectInvoiceTarget(null);
      setRejectInvoiceNotes("");
      setProofSheetInvoice(null);
      setFeedbackBanner({
        variant: "info",
        title: "Ditolak",
        description: "Status pembayaran telah ditolak.",
      });
      await loadInvoices(true);
    } catch (err: any) {
      setRejectInvoiceError(err?.message || "Gagal menolak pembayaran.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectPayment = (inv: Invoice) => {
    setProofSheetInvoice(null);
    setProofActionError(null);
    setRejectInvoiceError(null);
    setRejectInvoiceTarget(inv);
    setRejectInvoiceNotes(
      "Bukti pembayaran tidak sesuai atau kurang jelas. Mohon unggah ulang."
    );
  };

  const handleOpenCreateInvoice = () => {
    setInvoiceTitle("SPP Sekolah");
    setInvoiceDescription("Iuran Penyelenggaraan Pendidikan");
    setInvoiceAmountStr("250000");
    setInvoiceDueDate(getWibNextMonthTenthStr());
    setInvoiceFormError(null);
    setInvoiceModalVisible(true);
  };

  const handleOpenFinanceExport = () => {
    setExportFinanceMonth(getWibDateOffsetStr(0).slice(0, 7));
    setExportFinanceError(null);
    setExportFinanceSuccess(null);
    setExportFinanceSheetOpen(true);
  };

  const handleDownloadFinanceExport = async () => {
    setExportFinanceError(null);
    setExportFinanceSuccess(null);
    setExportingFinance(true);
    try {
      const { bytes, filename } = await api.downloadInvoicesExportXlsx({
        month: exportFinanceUseMonth ? exportFinanceMonth : undefined,
        status: exportFinanceStatus || undefined,
      });
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setExportFinanceError(
          downloadRes.message || "Unduh file Excel saat ini tersedia di versi Web."
        );
        return;
      }
      setExportFinanceSuccess(`File ${filename} berhasil diunduh.`);
    } catch (err: any) {
      setExportFinanceError(
        err?.message || "Gagal mengunduh buku kas SPP. Silakan coba kembali."
      );
    } finally {
      setExportingFinance(false);
    }
  };

  const handleCreateInvoice = async () => {
    if (!selectedStudentForInvoice) {
      setInvoiceFormError("Pilih siswa yang akan ditagihkan.");
      return;
    }
    if (invoiceTitle.trim().length < 3) {
      setInvoiceFormError("Judul tagihan minimal 3 karakter.");
      return;
    }
    const amountNum = parseFloat(invoiceAmountStr);
    if (isNaN(amountNum) || amountNum <= 0) {
      setInvoiceFormError("Nominal tagihan harus berupa angka positif.");
      return;
    }
    if (!invoiceDueDate.trim()) {
      setInvoiceFormError("Tanggal jatuh tempo wajib diisi (YYYY-MM-DD).");
      return;
    }

    setCreatingInvoice(true);
    setInvoiceFormError(null);

    try {
      await api.createInvoice({
        student_id: selectedStudentForInvoice,
        title: invoiceTitle.trim(),
        description: invoiceDescription.trim() || undefined,
        amount: amountNum,
        due_date: invoiceDueDate.trim(),
      });

      setFeedbackBanner({
        variant: "info",
        title: "Berhasil",
        description: "Tagihan baru berhasil diterbitkan.",
      });
      setInvoiceModalVisible(false);
      await loadInvoices(true);
    } catch (err: any) {
      setInvoiceFormError(err?.message || "Gagal menerbitkan tagihan.");
    } finally {
      setCreatingInvoice(false);
    }
  };

  // Handler Guru Akademik
  const handleOpenCreateAssignment = () => {
    const defaultClass =
      selectedClassFilter !== "ALL"
        ? selectedClassFilter
        : classes && classes.length > 0
        ? classes[0].id
        : "cls_4a";

    setAssignmentClassId(defaultClass);
    setAssignmentTitle("");
    setAssignmentSubject("Matematika");
    setAssignmentDescription("");
    setAssignmentDueDate(getWibDateOffsetStr(7));
    setAssignmentFormError(null);
    setAssignmentModalVisible(true);
  };

  const handleCreateAssignment = async () => {
    if (assignmentTitle.trim().length < 3) {
      setAssignmentFormError("Judul tugas minimal 3 karakter.");
      return;
    }
    if (!assignmentSubject.trim()) {
      setAssignmentFormError("Mata pelajaran wajib diisi.");
      return;
    }
    if (!assignmentDueDate.trim()) {
      setAssignmentFormError("Tenggat pengumpulan wajib diisi.");
      return;
    }

    setCreatingAssignment(true);
    setAssignmentFormError(null);

    try {
      await api.createAssignment({
        class_id: assignmentClassId || "cls_4a",
        title: assignmentTitle.trim(),
        subject: assignmentSubject.trim(),
        description: assignmentDescription.trim() || "Kerjakan latihan di buku modul.",
        due_date: assignmentDueDate.trim(),
      });

      setFeedbackBanner({
        variant: "info",
        title: "Berhasil",
        description: "Tugas baru berhasil dibagikan.",
      });
      setAssignmentModalVisible(false);
      await loadAssignments(true);
    } catch (err: any) {
      setAssignmentFormError(err?.message || "Gagal membuat tugas.");
    } finally {
      setCreatingAssignment(false);
    }
  };

  const handleOpenDeleteAssignment = (assignment: Assignment) => {
    setSelectedAssignment(null);
    setDeleteAssignmentError(null);
    setDeleteAssignmentTarget(assignment);
  };

  const handleCloseDeleteAssignment = () => {
    if (deletingAssignment) return;
    setDeleteAssignmentTarget(null);
    setDeleteAssignmentError(null);
  };

  const handleConfirmDeleteAssignment = async () => {
    if (!deleteAssignmentTarget) return;
    setDeletingAssignment(true);
    setDeleteAssignmentError(null);

    try {
      await api.deleteAssignment(deleteAssignmentTarget.id);
      setDeleteAssignmentTarget(null);
      setSelectedAssignment(null);
      await loadAssignments(true);
    } catch (err: any) {
      setDeleteAssignmentError(err?.message || "Gagal menghapus tugas.");
    } finally {
      setDeletingAssignment(false);
    }
  };

  const handleOpenCreateGrade = (prefillSubject?: string) => {
    setGradeAssessmentType(AssessmentType.UH);
    setGradeAssessmentTitle("");
    setGradeSubject(prefillSubject || "Matematika");
    setGradeSemester(1);
    setGradeAcademicYear("2026/2027");
    setGradeScoreStr("85");
    setGradeNotes("Sangat baik dalam pemahaman konsep.");
    setGradeFormError(null);
    setGradeModalVisible(true);
  };

  const handleCreateGrade = async () => {
    if (!selectedStudentForGrade) {
      setGradeFormError("Pilih siswa terlebih dahulu.");
      return;
    }
    if (!gradeSubject.trim()) {
      setGradeFormError("Mata pelajaran wajib diisi.");
      return;
    }
    const scoreNum = parseFloat(gradeScoreStr);
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      setGradeFormError("Nilai skor harus di antara 0 dan 100.");
      return;
    }

    setCreatingGrade(true);
    setGradeFormError(null);

    try {
      await api.createGrade({
        student_id: selectedStudentForGrade,
        subject: gradeSubject.trim(),
        assessment_type: gradeAssessmentType,
        assessment_title: gradeAssessmentTitle.trim() || undefined,
        semester: gradeSemester,
        academic_year: gradeAcademicYear.trim(),
        score: scoreNum,
        notes: gradeNotes.trim() || undefined,
      });

      setFeedbackBanner({
        variant: "info",
        title: "Berhasil",
        description: `Nilai ${ASSESSMENT_TYPE_LABELS[gradeAssessmentType]} berhasil disimpan.`,
      });
      setGradeModalVisible(false);
      await loadGradesForStudent(selectedStudentForGrade);
    } catch (err: any) {
      setGradeFormError(err?.message || "Gagal menyimpan nilai.");
    } finally {
      setCreatingGrade(false);
    }
  };

  const renderResponsiveHeader = (opts: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    ctaA11y: string;
    onPressCta: () => void;
    secondaryAction?: {
      label: string;
      a11y: string;
      icon: keyof typeof Ionicons.glyphMap;
      onPress: () => void;
    };
    tertiaryAction?: {
      label: string;
      a11y: string;
      icon: keyof typeof Ionicons.glyphMap;
      onPress: () => void;
    };
  }) => {
    if (isTablet) {
      return (
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {opts.title}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {opts.subtitle}
            </Text>
          </View>

          <View style={styles.headerUtilityGroup}>
            {opts.tertiaryAction && (
              <SpringPressable
                onPress={opts.tertiaryAction.onPress}
                style={styles.secondaryHeaderPill}
                accessibilityRole="button"
                accessibilityLabel={opts.tertiaryAction.a11y}
              >
                <Ionicons
                  name={opts.tertiaryAction.icon}
                  size={16}
                  color={shadcn.foreground}
                />
                <Text style={styles.secondaryHeaderText}>
                  {opts.tertiaryAction.label}
                </Text>
              </SpringPressable>
            )}
            {opts.secondaryAction && (
              <SpringPressable
                onPress={opts.secondaryAction.onPress}
                style={styles.secondaryHeaderPill}
                accessibilityRole="button"
                accessibilityLabel={opts.secondaryAction.a11y}
              >
                <Ionicons
                  name={opts.secondaryAction.icon}
                  size={16}
                  color={shadcn.foreground}
                />
                <Text style={styles.secondaryHeaderText}>
                  {opts.secondaryAction.label}
                </Text>
              </SpringPressable>
            )}
            <SpringPressable
              onPress={opts.onPressCta}
              style={styles.quickCreatePill}
              accessibilityRole="button"
              accessibilityLabel={opts.ctaA11y}
            >
              <Ionicons name="add" size={16} color={bento.obsidianForeground} />
              <Text style={styles.quickCreateText}>{opts.ctaLabel}</Text>
            </SpringPressable>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.headerMobileStack}>
        <View style={styles.headerMobileUtilityBar}>
          <View style={styles.headerMobileActionsRow}>
            <SpringPressable
              onPress={opts.onPressCta}
              style={styles.quickCreatePill}
              accessibilityRole="button"
              accessibilityLabel={opts.ctaA11y}
            >
              <Ionicons name="add" size={16} color={bento.obsidianForeground} />
              <Text style={styles.quickCreateText}>{opts.ctaLabel}</Text>
            </SpringPressable>

            {opts.secondaryAction && (
              <SpringPressable
                onPress={opts.secondaryAction.onPress}
                style={styles.secondaryHeaderPill}
                accessibilityRole="button"
                accessibilityLabel={opts.secondaryAction.a11y}
              >
                <Ionicons
                  name={opts.secondaryAction.icon}
                  size={16}
                  color={shadcn.foreground}
                />
                <Text style={styles.secondaryHeaderText}>
                  {opts.secondaryAction.label}
                </Text>
              </SpringPressable>
            )}
            {opts.tertiaryAction && (
              <SpringPressable
                onPress={opts.tertiaryAction.onPress}
                style={styles.secondaryHeaderPill}
                accessibilityRole="button"
                accessibilityLabel={opts.tertiaryAction.a11y}
              >
                <Ionicons
                  name={opts.tertiaryAction.icon}
                  size={16}
                  color={shadcn.foreground}
                />
                <Text style={styles.secondaryHeaderText}>
                  {opts.tertiaryAction.label}
                </Text>
              </SpringPressable>
            )}
          </View>
        </View>

        <View style={styles.headerMobileTitleBlock}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {opts.title}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {opts.subtitle}
          </Text>
        </View>
      </View>
    );
  };

  const renderDesktopMetricCard = (opts: {
    tone: "butter" | "iceBlue" | "mint";
    value: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    trendText: string;
    onPress: () => void;
  }) => {
    const bg =
      opts.tone === "butter"
        ? bento.butter
        : opts.tone === "iceBlue"
        ? bento.iceBlue
        : bento.mint;
    const trendColor =
      opts.tone === "butter"
        ? bento.butterText
        : opts.tone === "iceBlue"
        ? bento.iceBlueText
        : bento.mintText;

    return (
      <SpringPressable
        onPress={opts.onPress}
        accessibilityRole="button"
        accessibilityLabel={`${opts.label}: ${opts.value}`}
        style={[styles.desktopMetricCard, { backgroundColor: bg }]}
      >
        <View style={styles.desktopMetricTextBlock}>
          <Text style={styles.desktopMetricValue} numberOfLines={1}>
            {opts.value}
          </Text>
          <Text style={styles.desktopMetricLabel} numberOfLines={1}>
            {opts.label}
          </Text>
        </View>
        <View style={styles.desktopMetricBottomRow}>
          <View style={styles.desktopMetricIconBox}>
            <Ionicons name={opts.icon} size={16} color={shadcn.foreground} />
          </View>
          <Text
            style={[styles.desktopMetricTrend, { color: trendColor }]}
            numberOfLines={1}
          >
            {opts.trendText}
          </Text>
        </View>
      </SpringPressable>
    );
  };

  if (isAdmin) {
    const waitingInvoices = invoices.filter(
      (inv) => inv.status === InvoiceStatus.WAITING_VERIFICATION
    );
    const unpaidInvoices = invoices.filter(
      (inv) =>
        inv.status === InvoiceStatus.UNPAID ||
        inv.status === InvoiceStatus.OVERDUE ||
        inv.status === InvoiceStatus.REJECTED
    );
    const paidInvoices = invoices.filter((inv) => inv.status === InvoiceStatus.PAID);
    const totalCollected = paidInvoices.reduce((acc, inv) => acc + (inv.amount || 0), 0);

    const filteredInvoices = invoices.filter((inv) => {
      if (invoiceFilter === "WAITING") return inv.status === InvoiceStatus.WAITING_VERIFICATION;
      if (invoiceFilter === "UNPAID")
        return (
          inv.status === InvoiceStatus.UNPAID ||
          inv.status === InvoiceStatus.OVERDUE ||
          inv.status === InvoiceStatus.REJECTED
        );
      if (invoiceFilter === "PAID") return inv.status === InvoiceStatus.PAID;
      return true;
    });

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
              refreshing={invoicesRefreshing}
              onRefresh={() => loadInvoices(true)}
              colors={[shadcn.primary]}
              tintColor={shadcn.primary}
            />
          }
        >
          {renderResponsiveHeader({
            title: "Keuangan Sekolah",
            subtitle: "Verifikasi bukti bayar dan kelola tagihan SPP",
            ctaLabel: "Buat Tagihan",
            ctaA11y: "Buat tagihan SPP baru",
            onPressCta: handleOpenCreateInvoice,
            secondaryAction: {
              label: "Tagihan Massal",
              a11y: "Terbitkan tagihan SPP massal per kelas atau sekolah",
              icon: "layers-outline",
              onPress: () => setBulkInvoiceSheetOpen(true),
            },
            tertiaryAction: {
              label: "Ekspor Excel",
              a11y: "Ekspor buku kas SPP ke Excel",
              icon: "download-outline",
              onPress: handleOpenFinanceExport,
            },
          })}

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

          {/* Strip 3 Metrik Operasional */}
          <StaggerItem index={0}>
            {isTablet ? (
              <View style={styles.statsRowTablet}>
                {renderDesktopMetricCard({
                  tone: "butter",
                  value: String(waitingInvoices.length),
                  label: "Perlu Verifikasi",
                  icon: "hourglass-outline",
                  trendText: "Prioritas",
                  onPress: () => setInvoiceFilter("WAITING"),
                })}
                {renderDesktopMetricCard({
                  tone: "iceBlue",
                  value: String(unpaidInvoices.length),
                  label: "Belum Lunas",
                  icon: "time-outline",
                  trendText: "Menunggu bayar",
                  onPress: () => setInvoiceFilter("UNPAID"),
                })}
                {renderDesktopMetricCard({
                  tone: "mint",
                  value: formatRupiah(totalCollected),
                  label: "Terkumpul",
                  icon: "checkmark-circle-outline",
                  trendText: `${paidInvoices.length} lunas`,
                  onPress: () => setInvoiceFilter("PAID"),
                })}
              </View>
            ) : (
              <View style={styles.mobileStripSection}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={194}
                  decelerationRate="fast"
                  snapToAlignment="start"
                  contentContainerStyle={styles.mobileStripContent}
                >
                  <PastelStatCard
                    tone="butter"
                    value={String(waitingInvoices.length)}
                    label="Perlu Verifikasi"
                    icon="hourglass-outline"
                    trendText="Prioritas"
                    onPress={() => setInvoiceFilter("WAITING")}
                    style={styles.statCardItemMobile}
                  />
                  <PastelStatCard
                    tone="iceBlue"
                    value={String(unpaidInvoices.length)}
                    label="Belum Lunas"
                    icon="time-outline"
                    trendText="Menunggu bayar"
                    onPress={() => setInvoiceFilter("UNPAID")}
                    style={styles.statCardItemMobile}
                  />
                  <PastelStatCard
                    tone="mint"
                    value={formatRupiah(totalCollected)}
                    label="Terkumpul"
                    icon="checkmark-circle-outline"
                    trendText={`${paidInvoices.length} lunas`}
                    onPress={() => setInvoiceFilter("PAID")}
                    style={styles.statCardItemMobile}
                  />
                </ScrollView>
              </View>
            )}
          </StaggerItem>

          {/* Filter Chips Prioritas */}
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
                styles.filterChipsRow,
                !isTablet && { paddingHorizontal: responsiveHorizontalPadding },
              ]}
            >
              <Chip
                label="Perlu Verifikasi"
                selected={invoiceFilter === "WAITING"}
                onPress={() => setInvoiceFilter("WAITING")}
                count={waitingInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={`Filter tagihan perlu verifikasi, ${waitingInvoices.length} item`}
              />
              <Chip
                label="Belum Lunas"
                selected={invoiceFilter === "UNPAID"}
                onPress={() => setInvoiceFilter("UNPAID")}
                count={unpaidInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={`Filter tagihan belum lunas, ${unpaidInvoices.length} item`}
              />
              <Chip
                label="Lunas"
                selected={invoiceFilter === "PAID"}
                onPress={() => setInvoiceFilter("PAID")}
                count={paidInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={`Filter tagihan lunas, ${paidInvoices.length} item`}
              />
              <Chip
                label="Semua Tagihan"
                selected={invoiceFilter === "ALL"}
                onPress={() => setInvoiceFilter("ALL")}
                count={invoices.length}
                style={styles.filterChip}
                accessibilityLabel={`Filter semua tagihan, total ${invoices.length} item`}
              />
            </ScrollView>
          </View>

          {/* Daftar Tagihan */}
          {invoicesLoading && !invoicesRefreshing ? (
            <StateView type="loading" message="Memuat daftar tagihan sekolah..." />
          ) : invoicesError ? (
            <StateView
              type="error"
              title="Gagal Memuat Tagihan"
              message={invoicesError}
              actionLabel="Coba Lagi"
              onAction={() => loadInvoices()}
            />
          ) : filteredInvoices.length === 0 ? (
            <StateView
              type="empty"
              title={
                invoiceFilter === "WAITING"
                  ? "Antrean Verifikasi Bersih"
                  : "Tidak Ada Tagihan"
              }
              message={
                invoiceFilter === "WAITING"
                  ? "Semua bukti pembayaran yang masuk sudah diperiksa."
                  : "Belum ada tagihan pada kategori filter ini."
              }
            />
          ) : (
            <StaggerItem index={1}>
              <FadeSlideView
                transitionKey={invoiceFilter}
                offsetY={8}
                style={isTablet ? styles.gridTwoCol : styles.stackList}
              >
                {filteredInvoices.map((inv) => {
                  const isWaiting = inv.status === InvoiceStatus.WAITING_VERIFICATION;
                  const isPaid = inv.status === InvoiceStatus.PAID;
                  const isActionBusy = actionLoadingId === inv.id;

                  const badgeMeta: {
                    label: string;
                    variant: "success" | "warning" | "danger" | "neutral";
                  } =
                    inv.status === InvoiceStatus.PAID
                      ? { label: "Lunas", variant: "success" }
                      : inv.status === InvoiceStatus.WAITING_VERIFICATION
                      ? { label: "Verifikasi", variant: "warning" }
                      : inv.status === InvoiceStatus.OVERDUE
                      ? { label: "Terlambat", variant: "danger" }
                      : inv.status === InvoiceStatus.REJECTED
                      ? { label: "Ditolak", variant: "danger" }
                      : { label: "Belum Lunas", variant: "neutral" };

                  return (
                    <Card
                      key={inv.id}
                      style={[
                        styles.invoiceCard,
                        isTablet && styles.cardHalfWidth,
                      ]}
                    >
                      <View style={styles.invoiceTopRow}>
                        <View style={styles.invoiceStudentCol}>
                          <Text style={styles.invoiceTitle} numberOfLines={1}>
                            {inv.title}
                          </Text>
                          <Text style={styles.invoiceSubtitle} numberOfLines={1}>
                            {inv.student_name || "Siswa"}
                            {inv.class_name ? ` · Kelas ${inv.class_name}` : ""}
                          </Text>
                        </View>
                        <Badge label={badgeMeta.label} variant={badgeMeta.variant} />
                      </View>

                      <View style={styles.invoiceAmountRow}>
                        <Text style={styles.invoiceAmountText}>
                          {formatRupiah(inv.amount)}
                        </Text>
                        <Text style={styles.invoiceDueText} numberOfLines={1}>
                          Tempo {formatWibDate(inv.due_date)}
                        </Text>
                      </View>

                      {isWaiting && (
                        <View style={styles.verificationBox}>
                          <Separator style={styles.verifySeparator} />
                          <View style={styles.proofSummaryRow}>
                            <View style={styles.proofSummaryTextCol}>
                              <Text style={styles.proofMethodText} numberOfLines={1}>
                                {inv.payment_method || "Transfer Bank"}
                                {inv.payment_ref ? ` · ${inv.payment_ref}` : ""}
                              </Text>
                              {Boolean(inv.proof_note) && (
                                <Text style={styles.proofNoteSnippet} numberOfLines={1}>
                                  "{inv.proof_note}"
                                </Text>
                              )}
                            </View>

                            <SpringPressable
                              onPress={() => setProofSheetInvoice(inv)}
                              style={styles.viewProofBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`Lihat bukti bayar ${inv.title}`}
                            >
                              <Ionicons
                                name="receipt-outline"
                                size={15}
                                color={bento.iceBlueText}
                              />
                              <Text style={styles.viewProofText}>Lihat Bukti</Text>
                            </SpringPressable>
                          </View>

                          <View style={styles.verifyActionsRow}>
                            <Button
                              title="Tolak"
                              variant="outline"
                              size="sm"
                              onPress={() => handleRejectPayment(inv)}
                              disabled={isActionBusy}
                              leftIcon={
                                <Ionicons
                                  name="close-circle-outline"
                                  size={16}
                                  color={shadcn.status.danger.text}
                                />
                              }
                              accessibilityLabel={`Tolak bukti pembayaran ${inv.title}`}
                              style={styles.rejectBtn}
                              textStyle={styles.rejectBtnText}
                            />
                            <Button
                              title="Sahkan SPP"
                              variant="default"
                              size="sm"
                              onPress={() => handleVerifyPaid(inv)}
                              disabled={isActionBusy}
                              loading={isActionBusy}
                              leftIcon={
                                <Ionicons
                                  name="checkmark-circle-outline"
                                  size={16}
                                  color={bento.obsidianForeground}
                                />
                              }
                              accessibilityLabel={`Setujui dan verifikasi lunas ${inv.title}`}
                              style={styles.approveBtn}
                            />
                          </View>
                        </View>
                      )}

                      {isPaid && Boolean(inv.receipt_no) && (
                        <View style={styles.receiptBox}>
                          <Ionicons
                            name="checkmark-circle"
                            size={16}
                            color={shadcn.status.success.text}
                          />
                          <Text style={styles.receiptNoText}>
                            No. Kuitansi: {inv.receipt_no}
                          </Text>
                        </View>
                      )}
                    </Card>
                  );
                })}
              </FadeSlideView>
            </StaggerItem>
          )}

          {/* Pop-up Card Detail Bukti Bayar */}
          <Sheet
            visible={Boolean(proofSheetInvoice)}
            onClose={() => {
              setProofSheetInvoice(null);
              setProofActionError(null);
            }}
            title="Rincian Bukti Pembayaran"
            variant="floating"
          >
            {proofSheetInvoice && (
              <View style={styles.sheetBody}>
                {Boolean(proofActionError) && (
                  <Alert
                    variant="destructive"
                    title="Kendala"
                    description={proofActionError!}
                    style={styles.feedbackAlert}
                  />
                )}
                <View style={styles.proofSheetSummary}>
                  <Text style={styles.proofSheetTitle}>
                    {proofSheetInvoice.title}
                  </Text>
                  <Text style={styles.proofSheetSub}>
                    {proofSheetInvoice.student_name || "Siswa"}
                    {proofSheetInvoice.class_name
                      ? ` · Kelas ${proofSheetInvoice.class_name}`
                      : ""}
                  </Text>
                  <Separator style={styles.receiptDivider} />
                  <Text style={styles.receiptLabel}>Nominal Tagihan</Text>
                  <Text style={styles.receiptValueHighlight}>
                    {formatRupiah(proofSheetInvoice.amount)}
                  </Text>
                </View>

                <View style={styles.proofMetaList}>
                  <View style={styles.proofMetaRow}>
                    <Text style={styles.proofMetaKey}>Metode Bayar</Text>
                    <Text style={styles.proofMetaVal}>
                      {proofSheetInvoice.payment_method || "Transfer Bank"}
                    </Text>
                  </View>
                  {Boolean(proofSheetInvoice.payment_ref) && (
                    <>
                      <Separator style={styles.proofMetaDivider} />
                      <View style={styles.proofMetaRow}>
                        <Text style={styles.proofMetaKey}>No. Referensi</Text>
                        <View style={styles.proofMetaRefRow}>
                          <Text style={styles.proofMetaVal}>
                            {proofSheetInvoice.payment_ref}
                          </Text>
                          <MorphingCopyButton
                            value={proofSheetInvoice.payment_ref!}
                            compact
                            accessibilityLabel="Salin nomor referensi pembayaran"
                          />
                        </View>
                      </View>
                    </>
                  )}
                  {Boolean(proofSheetInvoice.proof_note) && (
                    <>
                      <Separator style={styles.proofMetaDivider} />
                      <View style={styles.proofMetaRow}>
                        <Text style={styles.proofMetaKey}>Catatan Wali</Text>
                        <Text style={styles.proofMetaVal}>
                          "{proofSheetInvoice.proof_note}"
                        </Text>
                      </View>
                    </>
                  )}
                  {Boolean(proofSheetInvoice.payment_proof_url) && (
                    <SpringPressable
                      onPress={() => {
                        const proofUrl = proofSheetInvoice.payment_proof_url!;
                        if (!isAllowedAttachmentRef(proofUrl)) {
                          setProofActionError(
                            "Berkas bukti bayar tidak valid."
                          );
                          return;
                        }
                        if (proofUrl.startsWith("/api/attachments/")) {
                          setPreviewAttachmentUrl(proofUrl);
                          return;
                        }
                        Linking.openURL(proofUrl).catch(() => {
                          setProofActionError(
                            "Tautan berkas bukti bayar tidak dapat dibuka pada perangkat ini."
                          );
                        });
                      }}
                      style={styles.openProofLinkBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Buka berkas bukti bayar"
                    >
                      <Ionicons
                        name="document-attach-outline"
                        size={16}
                        color={bento.iceBlueText}
                      />
                      <Text style={styles.openProofLinkText}>
                        Pratinjau Lampiran Bukti Transfer
                      </Text>
                    </SpringPressable>
                  )}
                </View>

                <View style={styles.verifyActionsRow}>
                  <Button
                    title="Tolak"
                    variant="outline"
                    onPress={() => handleRejectPayment(proofSheetInvoice)}
                    disabled={actionLoadingId === proofSheetInvoice.id}
                    style={styles.rejectBtn}
                    textStyle={styles.rejectBtnText}
                  />
                  <Button
                    title="Sahkan SPP"
                    variant="default"
                    onPress={() => handleVerifyPaid(proofSheetInvoice)}
                    disabled={actionLoadingId === proofSheetInvoice.id}
                    loading={actionLoadingId === proofSheetInvoice.id}
                    accessibilityLabel={`Setujui dan verifikasi lunas ${proofSheetInvoice.title}`}
                    style={styles.approveBtn}
                  />
                </View>
              </View>
            )}
          </Sheet>

          {/* Sheet Konfirmasi Tolak Pembayaran */}
          <Sheet
            visible={Boolean(rejectInvoiceTarget)}
            onClose={() => {
              setRejectInvoiceTarget(null);
              setRejectInvoiceNotes("");
              setRejectInvoiceError(null);
            }}
            title="Tolak Bukti Pembayaran"
            variant="floating"
          >
            {rejectInvoiceTarget && (
              <View style={styles.sheetBody}>
                {Boolean(rejectInvoiceError) && (
                  <Alert
                    variant="destructive"
                    title="Kendala"
                    description={rejectInvoiceError!}
                    style={styles.feedbackAlert}
                  />
                )}
                <View style={styles.proofSheetSummary}>
                  <Text style={styles.proofSheetTitle}>
                    {rejectInvoiceTarget.title}
                  </Text>
                  <Text style={styles.proofSheetSub}>
                    {rejectInvoiceTarget.student_name || "Siswa"} ·{" "}
                    {formatRupiah(rejectInvoiceTarget.amount)}
                  </Text>
                </View>

                <Label>Catatan Penolakan untuk Wali Murid</Label>
                <Input
                  value={rejectInvoiceNotes}
                  onChangeText={setRejectInvoiceNotes}
                  placeholder="Tuliskan alasan penolakan bukti bayar..."
                  multiline
                  numberOfLines={3}
                  accessibilityLabel="Catatan penolakan pembayaran"
                />

                <View style={styles.verifyActionsRow}>
                  <Button
                    title="Batal"
                    variant="outline"
                    onPress={() => {
                      setRejectInvoiceTarget(null);
                      setRejectInvoiceNotes("");
                    }}
                    disabled={actionLoadingId === rejectInvoiceTarget.id}
                    style={styles.rejectBtn}
                  />
                  <Button
                    title={
                      actionLoadingId === rejectInvoiceTarget.id
                        ? "Memproses..."
                        : "Konfirmasi Tolak"
                    }
                    variant="destructive"
                    loading={actionLoadingId === rejectInvoiceTarget.id}
                    onPress={executeRejectPayment}
                    style={styles.confirmRejectBtn}
                  />
                </View>
              </View>
            )}
          </Sheet>

          {/* Sheet Buat Tagihan Baru */}
          <Sheet
            visible={invoiceModalVisible}
            onClose={() => setInvoiceModalVisible(false)}
            title="Buat Tagihan Baru"
            variant="floating"
          >
            <View style={styles.sheetBody}>
              {Boolean(invoiceFormError) && (
                <View style={styles.formErrorBox}>
                  <Ionicons name="alert-circle" size={18} color={shadcn.status.danger.text} />
                  <Text style={styles.formErrorText}>{invoiceFormError}</Text>
                </View>
              )}

              <Label required>Pilih Siswa Penerima</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.studentChipsScroll}
              >
                {students.map((st) => {
                  const isSelected = selectedStudentForInvoice === st.id;
                  return (
                    <SpringPressable
                      key={st.id}
                      style={[
                        styles.choiceChip,
                        isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                      ]}
                      onPress={() => setSelectedStudentForInvoice(st.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Pilih ${st.full_name}`}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          isSelected
                            ? styles.choiceChipTextSelected
                            : styles.choiceChipTextUnselected,
                        ]}
                      >
                        {st.full_name} ({st.class_name || "Siswa"})
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>

              <Label required>Judul Tagihan</Label>
              <Input
                value={invoiceTitle}
                onChangeText={setInvoiceTitle}
                placeholder="Contoh: SPP Bulan November 2026"
                accessibilityLabel="Input judul tagihan"
              />

              <Label required>Nominal Pembayaran (Rp)</Label>
              <Input
                value={invoiceAmountStr}
                onChangeText={setInvoiceAmountStr}
                keyboardType="numeric"
                placeholder="250000"
                accessibilityLabel="Input nominal tagihan"
              />

              <Label required>Jatuh Tempo (YYYY-MM-DD)</Label>
              <Input
                value={invoiceDueDate}
                onChangeText={setInvoiceDueDate}
                placeholder="2026-12-10"
                accessibilityLabel="Input tanggal jatuh tempo"
              />

              <Label>Deskripsi / Keterangan (Opsional)</Label>
              <Input
                value={invoiceDescription}
                onChangeText={setInvoiceDescription}
                placeholder="Rincian tambahan..."
                accessibilityLabel="Input keterangan tagihan"
              />

              <Button
                title={creatingInvoice ? "Menerbitkan..." : "Terbitkan Tagihan"}
                onPress={handleCreateInvoice}
                variant="default"
                loading={creatingInvoice}
                accessibilityLabel="Konfirmasi terbitkan tagihan baru"
                style={styles.sheetSubmitBtn}
              />
            </View>
          </Sheet>

          {/* Pop-up Card Kuitansi Terbit */}
          <Sheet
            visible={Boolean(verifiedReceipt)}
            onClose={() => setVerifiedReceipt(null)}
            title="Kuitansi Resmi Diterbitkan"
            variant="floating"
          >
            {verifiedReceipt && (
              <View style={styles.receiptSheetBody}>
                <View style={styles.receiptIconCircle}>
                  <Ionicons name="checkmark-done" size={28} color={shadcn.status.success.text} />
                </View>
                <Text style={styles.receiptSheetTitle}>Verifikasi Pembayaran Berhasil</Text>
                <Text style={styles.receiptSheetSub}>
                  Bukti pembayaran telah disahkan dan kuitansi resmi dicatat ke sistem.
                </Text>

                <View style={styles.receiptDetailCard}>
                  <Text style={styles.receiptLabel}>Nomor Kuitansi Resmi:</Text>
                  <Text style={styles.receiptValueHighlight}>
                    {verifiedReceipt.receiptNo}
                  </Text>
                  <Separator style={styles.receiptDivider} />
                  <Text style={styles.receiptLabel}>Peserta Didik:</Text>
                  <Text style={styles.receiptValue}>{verifiedReceipt.studentName}</Text>
                  <Text style={styles.receiptLabel}>Jumlah Terbayar:</Text>
                  <Text style={styles.receiptValue}>
                    {formatRupiah(verifiedReceipt.amount)}
                  </Text>
                </View>

                <Button
                  title="Selesai & Tutup"
                  onPress={() => setVerifiedReceipt(null)}
                  variant="default"
                  accessibilityLabel="Tutup dialog kuitansi"
                  style={styles.sheetSubmitBtn}
                />
              </View>
            )}
          </Sheet>

          {/* Sheet Ekspor Buku Kas SPP (.xlsx) */}
          <Sheet
            visible={exportFinanceSheetOpen}
            onClose={() => !exportingFinance && setExportFinanceSheetOpen(false)}
            title="Ekspor Buku Kas SPP (.xlsx)"
            variant="floating"
          >
            <View style={styles.sheetBody}>
              <Label>Periode Tagihan</Label>
              <View style={styles.exportToggleRow}>
                <Chip
                  label="Semua Periode"
                  selected={!exportFinanceUseMonth}
                  onPress={() => setExportFinanceUseMonth(false)}
                  accessibilityLabel="Ekspor semua periode"
                />
                <Chip
                  label="Per Bulan"
                  selected={exportFinanceUseMonth}
                  onPress={() => setExportFinanceUseMonth(true)}
                  accessibilityLabel="Ekspor per bulan tertentu"
                />
              </View>

              {exportFinanceUseMonth && (
                <View style={styles.monthStepper}>
                  <SpringPressable
                    onPress={() =>
                      setExportFinanceMonth((prev) => shiftYearMonth(prev, -1))
                    }
                    style={styles.monthStepperBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Bulan sebelumnya"
                  >
                    <Ionicons
                      name="chevron-back"
                      size={18}
                      color={shadcn.foreground}
                    />
                  </SpringPressable>
                  <Text style={styles.monthStepperLabel}>
                    {formatYearMonthId(exportFinanceMonth)}
                  </Text>
                  <SpringPressable
                    onPress={() =>
                      setExportFinanceMonth((prev) => shiftYearMonth(prev, 1))
                    }
                    style={styles.monthStepperBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Bulan berikutnya"
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={shadcn.foreground}
                    />
                  </SpringPressable>
                </View>
              )}

              <Label>Filter Status Tagihan (Opsional)</Label>
              <View style={styles.exportStatusWrap}>
                {(
                  [
                    { value: "", label: "Semua" },
                    { value: InvoiceStatus.PAID, label: "Lunas" },
                    {
                      value: InvoiceStatus.WAITING_VERIFICATION,
                      label: "Menunggu Verifikasi",
                    },
                    { value: InvoiceStatus.UNPAID, label: "Belum Bayar" },
                    { value: InvoiceStatus.OVERDUE, label: "Terlambat" },
                    { value: InvoiceStatus.REJECTED, label: "Ditolak" },
                  ] as Array<{ value: "" | InvoiceStatus; label: string }>
                ).map((item) => (
                  <Chip
                    key={item.value || "ALL"}
                    label={item.label}
                    selected={exportFinanceStatus === item.value}
                    onPress={() => setExportFinanceStatus(item.value)}
                    accessibilityLabel={`Filter status ${item.label}`}
                  />
                ))}
              </View>

              {Boolean(exportFinanceError) && (
                <Alert
                  variant="destructive"
                  title="Gagal Mengunduh"
                  description={exportFinanceError!}
                />
              )}

              {Boolean(exportFinanceSuccess) && (
                <Alert
                  variant="info"
                  title="Berhasil"
                  description={exportFinanceSuccess!}
                />
              )}

              <Button
                title={exportingFinance ? "Menyiapkan File..." : "Unduh .xlsx"}
                variant="default"
                size="lg"
                loading={exportingFinance}
                onPress={handleDownloadFinanceExport}
                leftIcon={
                  <Ionicons
                    name="download-outline"
                    size={18}
                    color={shadcn.primaryForeground}
                  />
                }
                style={styles.sheetSubmitBtn}
              />
            </View>
          </Sheet>

          <BulkInvoiceSheet
            visible={bulkInvoiceSheetOpen}
            classes={classes || []}
            onClose={() => setBulkInvoiceSheetOpen(false)}
            onCreated={async (res) => {
              setFeedbackBanner({
                variant: "info",
                title: "Tagihan Massal Diterbitkan",
                description: `${res.created_count} tagihan baru diterbitkan (${res.skipped_count} dilewati karena sudah ada).`,
              });
              await loadInvoices(true);
            }}
          />

          <AttachmentViewerModal
            url={previewAttachmentUrl}
            title="Bukti Pembayaran SPP"
            onClose={() => setPreviewAttachmentUrl(null)}
          />
        </ScrollView>
      </View>
    );
  }

  const filteredAssignments =
    selectedClassFilter === "ALL"
      ? assignments
      : assignments.filter((a) => a.class_id === selectedClassFilter);

  const subjectReportRows = buildSubjectReportSummary(grades);
  const avgGradeScore =
    subjectReportRows.length > 0
      ? Math.round(
          subjectReportRows.reduce((acc, r) => acc + r.finalScore, 0) /
            subjectReportRows.length
        )
      : null;

  const filteredExamGrades =
    gradeTypeFilter === "ALL"
      ? grades
      : grades.filter((g) => (g.assessment_type || "UH") === gradeTypeFilter);

  const activeGradeStudent =
    students.find((s) => s.id === selectedStudentForGrade) || null;
  const teacherReportPdfData: ReportCardPdfData | null =
    activeGradeStudent && subjectReportRows.length > 0
      ? {
          studentName: activeGradeStudent.full_name,
          nis: activeGradeStudent.nis,
          className: activeGradeStudent.class_name || "Kelas",
          homeroomTeacher:
            activeGradeStudent.homeroom_teacher_name || user?.name || "Wali Kelas",
          semester: grades[0]?.semester || 1,
          academicYear: grades[0]?.academic_year || "2026/2027",
          rows: subjectReportRows,
          overallAverage: avgGradeScore ?? 0,
        }
      : null;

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
            refreshing={assignmentsRefreshing}
            onRefresh={() => {
              loadAssignments(true);
              if (selectedStudentForGrade) loadGradesForStudent(selectedStudentForGrade);
            }}
            colors={[shadcn.primary]}
            tintColor={shadcn.primary}
          />
        }
      >
        {renderResponsiveHeader({
          title: "Akademik Siswa",
          subtitle: "Kelola tugas PR kelas dan evaluasi nilai siswa",
          ctaLabel: teacherMode === "ASSIGNMENTS" ? "Buat Tugas" : "Input Nilai",
          ctaA11y:
            teacherMode === "ASSIGNMENTS"
              ? "Buat tugas kelas baru"
              : "Input nilai siswa baru",
          onPressCta:
            teacherMode === "ASSIGNMENTS"
              ? handleOpenCreateAssignment
              : () => handleOpenCreateGrade(),
        })}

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

        {/* Pemilih Kelas Ringkas */}
        <View
          style={[
            styles.filterSection,
            !isTablet && { marginHorizontal: -responsiveHorizontalPadding },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScrollView}
            contentContainerStyle={[
              styles.filterChipsRow,
              !isTablet && { paddingHorizontal: responsiveHorizontalPadding },
            ]}
          >
            {classOptions.map((cls) => {
              const isSelected = selectedClassFilter === cls.id;
              return (
                <SpringPressable
                  key={cls.id}
                  style={[
                    styles.choiceChip,
                    isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                  ]}
                  onPress={() => setSelectedClassFilter(cls.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter rombel ${cls.name}`}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.choiceChipText,
                      isSelected
                        ? styles.choiceChipTextSelected
                        : styles.choiceChipTextUnselected,
                    ]}
                  >
                    {cls.name}
                  </Text>
                </SpringPressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Segmented Tabs: Tugas & PR / Nilai */}
        <StaggerItem index={0}>
          <Tabs
            value={teacherMode}
            onValueChange={(val) => setTeacherMode(val as TeacherAcademicMode)}
            items={[
              {
                value: "ASSIGNMENTS",
                label: "Tugas & PR",
                count: filteredAssignments.length,
              },
              {
                value: "GRADES",
                label: "Nilai",
                count: grades.length,
              },
            ]}
          />
        </StaggerItem>

        <StaggerItem index={1}>
          <FadeSlideView transitionKey={teacherMode} offsetY={8}>
            {/* TAB 1: TUGAS & PR */}
            {teacherMode === "ASSIGNMENTS" && (
              <View style={styles.tabContentCol}>
                {assignmentsLoading && !assignmentsRefreshing ? (
                  <StateView type="loading" message="Memuat daftar tugas kelas..." />
                ) : assignmentsError ? (
                  <StateView
                    type="error"
                    title="Gagal Memuat Tugas"
                    message={assignmentsError}
                    actionLabel="Coba Lagi"
                    onAction={() => loadAssignments()}
                  />
                ) : filteredAssignments.length === 0 ? (
                  <StateView
                    type="empty"
                    title="Belum Ada Tugas"
                    message="Belum ada tugas atau PR aktif untuk rombel terpilih."
                    actionLabel="Buat Tugas Baru"
                    onAction={handleOpenCreateAssignment}
                  />
                ) : (
                  <View style={isTablet ? styles.gridTwoCol : styles.stackList}>
                    {filteredAssignments.map((item) => {
                      const urgency = getDueUrgencyMeta(item.due_date);
                      const className =
                        classOptions.find((c) => c.id === item.class_id)?.name ||
                        item.class_id;

                      return (
                        <Card
                          key={item.id}
                          style={[
                            styles.assignmentCard,
                            isTablet && styles.cardHalfWidth,
                          ]}
                        >
                          <View style={styles.assignmentTopRow}>
                            <Badge label={item.subject} variant="info" />
                            <Badge label={urgency.label} variant={urgency.tone} />
                          </View>

                          <Text style={styles.assignmentTitle} numberOfLines={2}>
                            {item.title}
                          </Text>

                          <Text style={styles.assignmentDesc} numberOfLines={2}>
                            {item.description}
                          </Text>

                          {/* Indikator Progres / Tenggat */}
                          <View style={styles.progressWrap}>
                            <View style={styles.progressTrack}>
                              <View
                                style={[
                                  styles.progressFill,
                                  {
                                    width: `${Math.round(urgency.progressRatio * 100)}%`,
                                    backgroundColor:
                                      urgency.tone === "danger"
                                        ? shadcn.destructive
                                        : urgency.tone === "warning"
                                        ? bento.butterText
                                        : bento.iceBlueActive,
                                  },
                                ]}
                              />
                            </View>
                            <View style={styles.progressMetaRow}>
                              <Text style={styles.assignmentMetaText} numberOfLines={1}>
                                {className} · Tenggat {formatWibDate(item.due_date)}
                              </Text>
                            </View>
                          </View>

                          <Separator style={styles.actionsSeparator} />

                          <View style={styles.assignmentCtaRow}>
                            <Button
                              title="Lihat Detail"
                              variant="outline"
                              size="sm"
                              onPress={() => setSelectedAssignment(item)}
                              accessibilityLabel={`Lihat detail tugas ${item.title}`}
                              style={styles.assignmentCtaBtn}
                            />
                            <Button
                              title="Hapus"
                              variant="outline"
                              size="sm"
                              onPress={() => handleOpenDeleteAssignment(item)}
                              accessibilityLabel={`Hapus tugas ${item.title}`}
                              style={[styles.assignmentCtaBtn, styles.assignmentDeleteBtn]}
                              textStyle={styles.assignmentDeleteBtnText}
                            />
                          </View>
                        </Card>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* TAB 2: NILAI & CATATAN SISWA */}
            {teacherMode === "GRADES" && (
              <View style={styles.tabContentCol}>
                <Label>Pilih Siswa Binaan</Label>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.filterScrollView}
                  contentContainerStyle={styles.studentChipsScroll}
                >
                  {classFilteredStudents.map((st) => {
                    const isSelected = selectedStudentForGrade === st.id;
                    return (
                      <SpringPressable
                        key={st.id}
                        style={[
                          styles.choiceChip,
                          isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                        ]}
                        onPress={() => setSelectedStudentForGrade(st.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Pilih siswa ${st.full_name}`}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.choiceChipText,
                            isSelected
                              ? styles.choiceChipTextSelected
                              : styles.choiceChipTextUnselected,
                          ]}
                        >
                          {st.full_name} ({st.class_name || "Siswa"})
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>

                {avgGradeScore !== null && (
                  <View style={styles.gradeSummaryStrip}>
                    <View style={styles.gradeSummaryCol}>
                      <Text style={styles.gradeSummaryLabel}>Rata-rata Akhir</Text>
                      <Text style={styles.gradeSummaryValue}>{avgGradeScore}</Text>
                    </View>
                    <View style={styles.gradeSummaryCol}>
                      <Text style={styles.gradeSummaryLabel}>Total Ujian</Text>
                      <Text style={styles.gradeSummaryValue}>
                        {grades.length} nilai · {subjectReportRows.length} mapel
                      </Text>
                    </View>
                    {teacherReportPdfData && (
                      <SpringPressable
                        onPress={() => setReportSheetOpen(true)}
                        style={styles.reportPdfPill}
                        accessibilityRole="button"
                        accessibilityLabel="Buka pratinjau dan cetak Rapor PDF siswa"
                      >
                        <Ionicons
                          name="document-text-outline"
                          size={15}
                          color={bento.obsidianForeground}
                        />
                        <Text style={styles.reportPdfPillText}>Rapor PDF</Text>
                      </SpringPressable>
                    )}
                  </View>
                )}

                {/* Filter Jenis Ujian: Semua | UH | UTS | UAS */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.filterScrollView}
                  contentContainerStyle={styles.studentChipsScroll}
                >
                  {(
                    [
                      { key: "ALL", label: "Semua Ujian", count: grades.length },
                      {
                        key: AssessmentType.UH,
                        label: "Ujian Harian (UH)",
                        count: grades.filter((g) => (g.assessment_type || "UH") === "UH")
                          .length,
                      },
                      {
                        key: AssessmentType.UTS,
                        label: "UTS",
                        count: grades.filter((g) => g.assessment_type === "UTS").length,
                      },
                      {
                        key: AssessmentType.UAS,
                        label: "UAS",
                        count: grades.filter((g) => g.assessment_type === "UAS").length,
                      },
                    ] as const
                  ).map((opt) => (
                    <Chip
                      key={opt.key}
                      label={opt.label}
                      count={opt.count}
                      selected={gradeTypeFilter === opt.key}
                      onPress={() => setGradeTypeFilter(opt.key)}
                      accessibilityLabel={`Filter ${opt.label}, ${opt.count} nilai`}
                    />
                  ))}
                </ScrollView>

                {gradesLoading ? (
                  <StateView type="loading" message="Memuat nilai ujian siswa..." />
                ) : filteredExamGrades.length === 0 ? (
                  <StateView
                    type="empty"
                    title="Belum Ada Nilai Ujian"
                    message={
                      gradeTypeFilter === "ALL"
                        ? "Siswa yang dipilih belum memiliki rekaman nilai ujian (UH, UTS, UAS)."
                        : `Belum ada nilai ${ASSESSMENT_TYPE_LABELS[gradeTypeFilter]} untuk siswa ini.`
                    }
                    actionLabel="Input Nilai Ujian"
                    onAction={() => handleOpenCreateGrade()}
                  />
                ) : (
                  <FadeSlideView
                    transitionKey={`${selectedStudentForGrade}-${gradeTypeFilter}`}
                    offsetY={6}
                  >
                    <View style={isTablet ? styles.gridTwoCol : styles.stackList}>
                      {filteredExamGrades.map((gr) => {
                        const isHigh = gr.score >= 75;
                        const examType = gr.assessment_type || AssessmentType.UH;
                        return (
                          <Card
                            key={gr.id}
                            style={[
                              styles.gradeCard,
                              isTablet && styles.cardHalfWidth,
                            ]}
                          >
                            <View style={styles.gradeCardTopRow}>
                              <View style={styles.gradeSubjectCol}>
                                <View style={styles.examBadgeTitleRow}>
                                  <Badge
                                    label={examType}
                                    variant={
                                      examType === "UAS"
                                        ? "default"
                                        : examType === "UTS"
                                        ? "warning"
                                        : "info"
                                    }
                                  />
                                  <Text style={styles.gradeSubjectTitle} numberOfLines={1}>
                                    {gr.subject}
                                  </Text>
                                </View>
                                <Text style={styles.gradeMetaSub} numberOfLines={1}>
                                  {gr.assessment_title
                                    ? `${gr.assessment_title} · `
                                    : ""}
                                  Sem {gr.semester} · TA {gr.academic_year}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.scorePill,
                                  {
                                    backgroundColor: isHigh
                                      ? bento.mint
                                      : bento.butter,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.scorePillText,
                                    {
                                      color: isHigh
                                        ? bento.mintText
                                        : bento.butterText,
                                    },
                                  ]}
                                >
                                  {gr.score}
                                </Text>
                              </View>
                            </View>
                            {Boolean(gr.notes) && (
                              <Text style={styles.gradeNotesText} numberOfLines={2}>
                                {gr.notes}
                              </Text>
                            )}
                          </Card>
                        );
                      })}
                    </View>
                  </FadeSlideView>
                )}
              </View>
            )}
          </FadeSlideView>
        </StaggerItem>

        {/* Sheet Detail / Kelola Tugas */}
        <Sheet
          visible={Boolean(selectedAssignment)}
          onClose={() => setSelectedAssignment(null)}
          title="Rincian Tugas Kelas"
        >
          {selectedAssignment && (
            <View style={styles.sheetBody}>
              <View style={styles.assignmentTopRow}>
                <Badge label={selectedAssignment.subject} variant="info" />
                <Badge
                  label={getDueUrgencyMeta(selectedAssignment.due_date).label}
                  variant={getDueUrgencyMeta(selectedAssignment.due_date).tone}
                />
              </View>
              <Text style={styles.detailSheetTitle}>{selectedAssignment.title}</Text>
              <Text style={styles.detailSheetMeta}>
                Tenggat: {formatWibDate(selectedAssignment.due_date)}
              </Text>
              <Separator style={styles.receiptDivider} />
              <Text style={styles.detailSheetDesc}>{selectedAssignment.description}</Text>

              <View style={styles.detailSheetActionsRow}>
                <Button
                  title="Hapus"
                  variant="outline"
                  onPress={() => handleOpenDeleteAssignment(selectedAssignment)}
                  accessibilityLabel={`Hapus tugas ${selectedAssignment.title}`}
                  style={[styles.assignmentCtaBtn, styles.assignmentDeleteBtn]}
                  textStyle={styles.assignmentDeleteBtnText}
                />
                <Button
                  title="Tutup"
                  variant="outline"
                  onPress={() => setSelectedAssignment(null)}
                  style={styles.assignmentCtaBtn}
                />
              </View>
            </View>
          )}
        </Sheet>

        {/* Sheet Konfirmasi Hapus Tugas */}
        <Sheet
          visible={Boolean(deleteAssignmentTarget)}
          onClose={handleCloseDeleteAssignment}
          title="Hapus Tugas?"
          variant="floating"
        >
          {deleteAssignmentTarget && (
            <View style={styles.sheetBody}>
              {Boolean(deleteAssignmentError) && (
                <View style={styles.formErrorBox}>
                  <Ionicons
                    name="alert-circle"
                    size={18}
                    color={shadcn.status.danger.text}
                  />
                  <Text style={styles.formErrorText}>{deleteAssignmentError}</Text>
                </View>
              )}

              <View style={styles.deleteSummaryBox}>
                <Text style={styles.deleteSummaryTitle}>
                  {deleteAssignmentTarget.title}
                </Text>
                <Text style={styles.deleteSummaryMeta}>
                  Mapel: {deleteAssignmentTarget.subject}
                </Text>
                <Text style={styles.deleteSummaryMeta}>
                  Tenggat: {formatWibDate(deleteAssignmentTarget.due_date)}
                </Text>
              </View>

              <Text style={styles.deleteConfirmHint}>
                Tugas yang sudah dihapus tidak dapat dikembalikan dan akan hilang dari daftar siswa.
              </Text>

              <View style={styles.verifyActionsRow}>
                <Button
                  title="Batal"
                  variant="outline"
                  onPress={handleCloseDeleteAssignment}
                  disabled={deletingAssignment}
                  style={styles.assignmentCtaBtn}
                />
                <Button
                  title={deletingAssignment ? "Menghapus..." : "Hapus Tugas"}
                  variant="destructive"
                  loading={deletingAssignment}
                  onPress={handleConfirmDeleteAssignment}
                  accessibilityLabel={`Konfirmasi hapus tugas ${deleteAssignmentTarget.title}`}
                  style={styles.confirmRejectBtn}
                />
              </View>
            </View>
          )}
        </Sheet>

        {/* Sheet Buat Tugas (Teacher) */}
        <Sheet
          visible={assignmentModalVisible}
          onClose={() => setAssignmentModalVisible(false)}
          title="Buat Tugas Baru"
          variant="floating"
        >
          <View style={styles.sheetBody}>
            {Boolean(assignmentFormError) && (
              <View style={styles.formErrorBox}>
                <Ionicons name="alert-circle" size={18} color={shadcn.status.danger.text} />
                <Text style={styles.formErrorText}>{assignmentFormError}</Text>
              </View>
            )}

            <Label required>Rombel / Kelas</Label>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.studentChipsScroll}
            >
              {classOptions
                .filter((c) => c.id !== "ALL")
                .map((cls) => {
                  const isSelected = assignmentClassId === cls.id;
                  return (
                    <SpringPressable
                      key={cls.id}
                      style={[
                        styles.choiceChip,
                        isSelected ? styles.choiceChipSelected : styles.choiceChipUnselected,
                      ]}
                      onPress={() => setAssignmentClassId(cls.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Pilih kelas ${cls.name}`}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          isSelected
                            ? styles.choiceChipTextSelected
                            : styles.choiceChipTextUnselected,
                        ]}
                      >
                        {cls.name}
                      </Text>
                    </SpringPressable>
                  );
                })}
            </ScrollView>

            <Label required>Mata Pelajaran</Label>
            <Input
              value={assignmentSubject}
              onChangeText={setAssignmentSubject}
              placeholder="Contoh: Matematika, Bahasa Indonesia, IPA"
              accessibilityLabel="Input mata pelajaran tugas"
            />

            <Label required>Judul Tugas / PR</Label>
            <Input
              value={assignmentTitle}
              onChangeText={setAssignmentTitle}
              placeholder="Contoh: Latihan Perkalian & Pembagian Bab 2"
              accessibilityLabel="Input judul tugas"
            />

            <Label required>Tenggat Pengumpulan (YYYY-MM-DD)</Label>
            <Input
              value={assignmentDueDate}
              onChangeText={setAssignmentDueDate}
              placeholder="2026-12-06"
              accessibilityLabel="Input batas waktu pengumpulan"
            />

            <Label>Petunjuk & Deskripsi Pengerjaan</Label>
            <Input
              value={assignmentDescription}
              onChangeText={setAssignmentDescription}
              multiline
              numberOfLines={3}
              placeholder="Instruksi pengerjaan bagi siswa dan panduan untuk orang tua..."
              accessibilityLabel="Input deskripsi tugas"
            />

            <Button
              title={creatingAssignment ? "Menyimpan..." : "Bagikan Tugas"}
              onPress={handleCreateAssignment}
              variant="default"
              loading={creatingAssignment}
              accessibilityLabel="Konfirmasi bagikan tugas ke siswa"
              style={styles.sheetSubmitBtn}
            />
          </View>
        </Sheet>

        {/* Floating Card Tambah Nilai Ujian (Teacher) */}
        <Sheet
          visible={gradeModalVisible}
          onClose={() => setGradeModalVisible(false)}
          title="Input Nilai Ujian Siswa"
          variant="floating"
        >
          <View style={styles.sheetBody}>
            {(() => {
              const targetSt = students.find((s) => s.id === selectedStudentForGrade);
              if (!targetSt) return null;
              return (
                <View style={styles.gradeTargetBanner}>
                  <Ionicons
                    name="person-outline"
                    size={16}
                    color={bento.iceBlueText}
                  />
                  <Text style={styles.gradeTargetBannerText} numberOfLines={1}>
                    Siswa: {targetSt.full_name}
                    {targetSt.class_name ? ` (Kelas ${targetSt.class_name})` : ""}
                  </Text>
                </View>
              );
            })()}
            {Boolean(gradeFormError) && (
              <View style={styles.formErrorBox}>
                <Ionicons name="alert-circle" size={18} color={shadcn.status.danger.text} />
                <Text style={styles.formErrorText}>{gradeFormError}</Text>
              </View>
            )}

            <Label required>Jenis Ujian</Label>
            <Tabs
              value={gradeAssessmentType}
              onValueChange={(val) => setGradeAssessmentType(val as AssessmentType)}
              items={[
                { value: AssessmentType.UH, label: "Ujian Harian" },
                { value: AssessmentType.UTS, label: "UTS" },
                { value: AssessmentType.UAS, label: "UAS" },
              ]}
            />

            <Label required>Mata Pelajaran</Label>
            <Input
              value={gradeSubject}
              onChangeText={setGradeSubject}
              placeholder="Contoh: Matematika"
              accessibilityLabel="Input mata pelajaran nilai"
            />

            <Label>Judul / Keterangan Ujian (Opsional)</Label>
            <Input
              value={gradeAssessmentTitle}
              onChangeText={setGradeAssessmentTitle}
              placeholder={
                gradeAssessmentType === AssessmentType.UH
                  ? "Contoh: UH Bab 2: Pecahan"
                  : gradeAssessmentType === AssessmentType.UTS
                  ? "Contoh: UTS Semester 1"
                  : "Contoh: UAS Semester 1"
              }
              accessibilityLabel="Input judul ujian"
            />

            <Label required>Nilai Skor (0 - 100)</Label>
            <Input
              value={gradeScoreStr}
              onChangeText={setGradeScoreStr}
              keyboardType="numeric"
              placeholder="85"
              accessibilityLabel="Input nilai angka siswa"
            />

            <View style={styles.inputDoubleRow}>
              <View style={styles.inputDoubleCol}>
                <Label required>Semester</Label>
                <Input
                  value={String(gradeSemester)}
                  onChangeText={(val) => setGradeSemester(parseInt(val, 10) || 1)}
                  keyboardType="numeric"
                  accessibilityLabel="Input semester"
                />
              </View>
              <View style={styles.inputDoubleCol}>
                <Label required>Tahun Ajaran</Label>
                <Input
                  value={gradeAcademicYear}
                  onChangeText={setGradeAcademicYear}
                  placeholder="2026/2027"
                  accessibilityLabel="Input tahun ajaran"
                />
              </View>
            </View>

            <Label>Catatan Guru & Evaluasi Capaian</Label>
            <Input
              value={gradeNotes}
              onChangeText={setGradeNotes}
              multiline
              numberOfLines={3}
              placeholder="Berikan umpan balik positif atau arahan perbaikan bagi siswa..."
              accessibilityLabel="Input catatan guru"
            />

            <Button
              title={creatingGrade ? "Menyimpan..." : "Simpan Nilai Ujian"}
              onPress={handleCreateGrade}
              variant="default"
              loading={creatingGrade}
              accessibilityLabel="Konfirmasi simpan nilai ujian siswa"
              style={styles.sheetSubmitBtn}
            />
          </View>
        </Sheet>

        <ReportCardPreviewSheet
          visible={reportSheetOpen}
          onClose={() => setReportSheetOpen(false)}
          data={teacherReportPdfData}
        />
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
  scrollContentDesktop: {
    width: "100%",
    maxWidth: 1000,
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
  headerMobileActionsRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  secondaryHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    borderWidth: 1,
    borderColor: shadcn.border,
  },
  secondaryHeaderText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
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
  statsRowTablet: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
  },
  desktopMetricCard: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    minHeight: 112,
    borderRadius: radius.xl,
    paddingVertical: 14,
    paddingHorizontal: 16,
    justifyContent: "space-between",
  },
  desktopMetricTextBlock: {
    minWidth: 0,
  },
  desktopMetricValue: {
    fontSize: typography.size.lg,
    fontWeight: typography.weight.bold,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  desktopMetricLabel: {
    fontSize: 13,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  desktopMetricBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    minWidth: 0,
  },
  desktopMetricIconBox: {
    width: 32,
    height: 32,
    borderRadius: shapes.menuItem,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  desktopMetricTrend: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    fontFamily: typography.family.semibold,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
    marginLeft: spacing.sm,
    textAlign: "right",
  },
  mobileStripSection: {
    marginHorizontal: -layout.mobilePaddingX,
  },
  mobileStripContent: {
    paddingHorizontal: layout.mobilePaddingX,
    gap: 12,
  },
  statCardItemMobile: {
    width: 182,
    minWidth: 0,
    overflow: "hidden",
    minHeight: 152,
  },
  filterSection: {
    alignSelf: "stretch",
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterChipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filterChip: {
    minWidth: 108,
  },
  stackList: {
    gap: spacing.md,
  },
  gridTwoCol: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: layout.bentoGap,
  },
  cardHalfWidth: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 260,
  },
  invoiceCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.sm,
  },
  invoiceTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  invoiceStudentCol: {
    flex: 1,
    minWidth: 0,
  },
  invoiceTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
  },
  invoiceSubtitle: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
    marginTop: 2,
  },
  invoiceAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  invoiceAmountText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.lg,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  invoiceDueText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    fontVariant: ["tabular-nums"],
    color: shadcn.mutedForeground,
  },
  verificationBox: {
    gap: spacing.sm,
  },
  verifySeparator: {
    marginVertical: 2,
  },
  proofSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  proofSummaryTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  proofMethodText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: shadcn.foreground,
  },
  proofNoteSnippet: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    fontStyle: "italic",
  },
  viewProofBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: bento.iceBlue,
  },
  viewProofText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
  verifyActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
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
    flex: 1.3,
    minHeight: touchTarget.minHeight,
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
  confirmRejectBtn: {
    flex: 1.3,
    minHeight: touchTarget.minHeight,
  },
  receiptBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: shadcn.border,
  },
  receiptNoText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.status.success.text,
    fontVariant: ["tabular-nums"],
  },
  tabContentCol: {
    gap: spacing.md,
  },
  assignmentCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.sm,
  },
  assignmentTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  assignmentTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
  },
  assignmentDesc: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
    lineHeight: 18,
  },
  progressWrap: {
    gap: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.full,
  },
  progressMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  assignmentMetaText: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  actionsSeparator: {
    marginVertical: 2,
  },
  assignmentCtaRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  assignmentCtaBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
  },
  assignmentDeleteBtn: {
    borderColor: shadcn.status.danger.border,
  },
  assignmentDeleteBtnText: {
    color: shadcn.status.danger.text,
    fontFamily: typography.family.semibold,
  },
  detailSheetActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  deleteSummaryBox: {
    backgroundColor: shadcn.status.danger.bg,
    borderWidth: 1,
    borderColor: shadcn.status.danger.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  deleteSummaryTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  deleteSummaryMeta: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  deleteConfirmHint: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    lineHeight: 18,
  },
  assignmentCtaPrimaryBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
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
  gradeSummaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xl,
    padding: spacing.md,
  },
  reportPdfPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
  },
  reportPdfPillText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.xs,
    color: bento.obsidianForeground,
  },
  examBadgeTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  gradeSummaryCol: {
    flex: 1,
    minWidth: 0,
  },
  gradeSummaryLabel: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
  gradeSummaryValue: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.lg,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
    marginTop: 2,
  },
  gradeCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    padding: layout.cardPadding,
    borderWidth: 1,
    borderColor: shadcn.border,
    minWidth: 0,
    overflow: "hidden",
    gap: spacing.xs,
  },
  gradeCardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  gradeSubjectCol: {
    flex: 1,
    minWidth: 0,
  },
  gradeSubjectTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
  },
  gradeMetaSub: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    marginTop: 2,
  },
  scorePill: {
    minWidth: 48,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  scorePillText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    fontVariant: ["tabular-nums"],
  },
  gradeNotesText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
    lineHeight: 18,
    marginTop: 2,
  },
  gradeTargetBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: bento.iceBlue,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  gradeTargetBannerText: {
    flex: 1,
    minWidth: 0,
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
  detailSheetTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.lg,
    color: shadcn.foreground,
  },
  detailSheetMeta: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
  },
  detailSheetDesc: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
    lineHeight: 22,
  },
  proofSheetSummary: {
    backgroundColor: bento.butter,
    borderRadius: shapes.inset,
    padding: spacing.lg,
    gap: 6,
  },
  proofSheetTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    lineHeight: typography.lineHeight.base,
    color: shadcn.foreground,
  },
  proofSheetSub: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    color: bento.pastelMutedText,
  },
  proofMetaList: {
    backgroundColor: bento.surface,
    borderRadius: shapes.inset,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  proofMetaDivider: {
    marginVertical: 0,
  },
  proofMetaRow: {
    gap: 4,
  },
  proofMetaRefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  proofMetaKey: {
    fontFamily: typography.family.medium,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    color: shadcn.mutedForeground,
  },
  proofMetaVal: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    lineHeight: typography.lineHeight.sm,
    color: shadcn.foreground,
    flexShrink: 1,
  },
  openProofLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: bento.iceBlue,
  },
  openProofLinkText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    color: bento.iceBlueText,
  },
  inputDoubleRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  inputDoubleCol: {
    flex: 1,
    minWidth: 0,
  },
  sheetBody: {
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  formErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: shadcn.status.danger.bg,
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
  },
  formErrorText: {
    fontFamily: typography.family.regular,
    color: shadcn.status.danger.text,
    fontSize: typography.size.xs,
    flex: 1,
  },
  sheetSubmitBtn: {
    marginTop: spacing.md,
    minHeight: touchTarget.minHeight,
  },
  receiptSheetBody: {
    alignItems: "center",
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  receiptIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: shadcn.status.success.bg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  receiptSheetTitle: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  receiptSheetSub: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    textAlign: "center",
    marginBottom: spacing.lg,
  },
  receiptDetailCard: {
    width: "100%",
    backgroundColor: bento.iceBlue,
    borderRadius: radius.xl,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  receiptLabel: {
    fontFamily: typography.family.regular,
    fontSize: 11,
    color: bento.pastelMutedText,
    marginBottom: 2,
  },
  receiptValueHighlight: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.base,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  receiptDivider: {
    marginVertical: spacing.sm,
  },
  receiptValue: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
    marginBottom: spacing.xs,
    fontVariant: ["tabular-nums"],
  },
  exportToggleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  monthStepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: 4,
    marginBottom: spacing.xs,
  },
  monthStepperBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: bento.pillSurface,
  },
  monthStepperLabel: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    color: shadcn.foreground,
  },
  exportStatusWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
});
