import React, { useState, useEffect, useCallback, useMemo } from "react";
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
  Role,
  Invoice,
  InvoiceStatus,
  Assignment,
  GradeNote,
  Student,
  AssessmentType,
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
import { useI18n, type Language } from "../../i18n";
import { tr } from "../../i18n/runtime";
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

function formatWibDate(
  raw: string | null | undefined,
  language: Language,
  opts?: { withTime?: boolean }
): string {
  const date = parseWibDate(raw);
  if (!date) return raw || "-";
  const locale = language === "id" ? "id-ID" : "en-GB";
  const datePart = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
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
    return { label: tr("staffFin.due.active"), tone: "info", progressRatio: 0.5 };
  }
  const diffDays = Math.round((dueMs - todayMs) / 86400000);
  if (diffDays < 0) {
    return {
      label: tr("staffFin.due.overdue"),
      tone: "danger",
      progressRatio: 1,
    };
  }
  if (diffDays === 0) {
    return {
      label: tr("staffFin.due.today"),
      tone: "warning",
      progressRatio: 0.9,
    };
  }
  if (diffDays <= 3) {
    return {
      label: tr("staffFin.due.daysLeft", { count: String(diffDays) }),
      tone: "warning",
      progressRatio: 0.7,
    };
  }
  return {
    label: tr("staffFin.due.daysAhead", { count: String(diffDays) }),
    tone: "info",
    progressRatio: 0.35,
  };
}

export function StaffFinanceOrAcademicScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const responsiveHorizontalPadding = isTablet
    ? layout.tabletPaddingX
    : layout.mobilePaddingX;

  const { user, classes } = useAuth();
  const isAdmin = user?.role === Role.ADMIN;

  const gradeTypeLabel = (type: AssessmentType): string => {
    switch (type) {
      case AssessmentType.UTS:
        return t("staffFin.gradeType.uts");
      case AssessmentType.UAS:
        return t("staffFin.gradeType.uas");
      default:
        return t("staffFin.gradeType.uh");
    }
  };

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
    return [{ id: "ALL", name: t("staffFin.classFilter.all") }, ...base];
  }, [classes, t]);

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
        title: t("staffFin.error.studentsTitle"),
        description: err?.message || t("staffFin.error.students"),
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
      setInvoicesError(err?.message || t("staffFin.error.invoices"));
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
      setAssignmentsError(err?.message || t("staffFin.error.assignments"));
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
        title: t("staffFin.error.gradesTitle"),
        description: err?.message || t("staffFin.error.grades"),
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
        notes: t("staffFin.verify.note"),
      });

      const receiptNo = res.invoice?.receipt_no || `KWT-${Date.now().toString().slice(-6)}`;
      setProofSheetInvoice(null);
      setVerifiedReceipt({
        receiptNo,
        studentName: inv.student_name || t("staffFin.studentFallbackFull"),
        amount: inv.amount,
      });

      await loadInvoices(true);
    } catch (err: any) {
      const msg = err?.message || t("staffFin.error.verify");
      if (proofSheetInvoice) {
        setProofActionError(msg);
      } else {
        setFeedbackBanner({
          variant: "destructive",
          title: t("staffFin.alert.problem"),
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
          rejectInvoiceNotes.trim() || t("staffFin.reject.defaultNote"),
      });
      setRejectInvoiceTarget(null);
      setRejectInvoiceNotes("");
      setProofSheetInvoice(null);
      setFeedbackBanner({
        variant: "info",
        title: t("staffFin.reject.doneTitle"),
        description: t("staffFin.reject.doneBody"),
      });
      await loadInvoices(true);
    } catch (err: any) {
      setRejectInvoiceError(err?.message || t("staffFin.error.reject"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectPayment = (inv: Invoice) => {
    setProofSheetInvoice(null);
    setProofActionError(null);
    setRejectInvoiceError(null);
    setRejectInvoiceTarget(inv);
    setRejectInvoiceNotes(t("staffFin.reject.prefillNote"));
  };

  const handleOpenCreateInvoice = () => {
    setInvoiceTitle(t("staffFin.invoice.defaultTitle"));
    setInvoiceDescription(t("staffFin.invoice.defaultDesc"));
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
          downloadRes.message || t("staffFin.export.webOnly")
        );
        return;
      }
      setExportFinanceSuccess(t("staffFin.export.done", { filename }));
    } catch (err: any) {
      setExportFinanceError(err?.message || t("staffFin.export.error"));
    } finally {
      setExportingFinance(false);
    }
  };

  const handleCreateInvoice = async () => {
    if (!selectedStudentForInvoice) {
      setInvoiceFormError(t("staffFin.invoice.error.student"));
      return;
    }
    if (invoiceTitle.trim().length < 3) {
      setInvoiceFormError(t("staffFin.invoice.error.title"));
      return;
    }
    const amountNum = parseFloat(invoiceAmountStr);
    if (isNaN(amountNum) || amountNum <= 0) {
      setInvoiceFormError(t("staffFin.invoice.error.amount"));
      return;
    }
    if (!invoiceDueDate.trim()) {
      setInvoiceFormError(t("staffFin.invoice.error.due"));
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
        title: t("staffFin.success.title"),
        description: t("staffFin.invoice.created"),
      });
      setInvoiceModalVisible(false);
      await loadInvoices(true);
    } catch (err: any) {
      setInvoiceFormError(err?.message || t("staffFin.invoice.error.create"));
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
    setAssignmentSubject(t("staffFin.assignment.defaultSubject"));
    setAssignmentDescription("");
    setAssignmentDueDate(getWibDateOffsetStr(7));
    setAssignmentFormError(null);
    setAssignmentModalVisible(true);
  };

  const handleCreateAssignment = async () => {
    if (assignmentTitle.trim().length < 3) {
      setAssignmentFormError(t("staffFin.assignment.error.title"));
      return;
    }
    if (!assignmentSubject.trim()) {
      setAssignmentFormError(t("staffFin.assignment.error.subject"));
      return;
    }
    if (!assignmentDueDate.trim()) {
      setAssignmentFormError(t("staffFin.assignment.error.due"));
      return;
    }

    setCreatingAssignment(true);
    setAssignmentFormError(null);

    try {
      await api.createAssignment({
        class_id: assignmentClassId || "cls_4a",
        title: assignmentTitle.trim(),
        subject: assignmentSubject.trim(),
        description:
          assignmentDescription.trim() || t("staffFin.assignment.defaultDesc"),
        due_date: assignmentDueDate.trim(),
      });

      setFeedbackBanner({
        variant: "info",
        title: t("staffFin.success.title"),
        description: t("staffFin.assignment.created"),
      });
      setAssignmentModalVisible(false);
      await loadAssignments(true);
    } catch (err: any) {
      setAssignmentFormError(err?.message || t("staffFin.assignment.error.create"));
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
      setDeleteAssignmentError(
        err?.message || t("staffFin.assignment.error.delete")
      );
    } finally {
      setDeletingAssignment(false);
    }
  };

  const handleOpenCreateGrade = (prefillSubject?: string) => {
    setGradeAssessmentType(AssessmentType.UH);
    setGradeAssessmentTitle("");
    setGradeSubject(prefillSubject || t("staffFin.grade.defaultSubject"));
    setGradeSemester(1);
    setGradeAcademicYear("2026/2027");
    setGradeScoreStr("85");
    setGradeNotes(t("staffFin.grade.defaultNotes"));
    setGradeFormError(null);
    setGradeModalVisible(true);
  };

  const handleCreateGrade = async () => {
    if (!selectedStudentForGrade) {
      setGradeFormError(t("staffFin.grade.error.student"));
      return;
    }
    if (!gradeSubject.trim()) {
      setGradeFormError(t("staffFin.assignment.error.subject"));
      return;
    }
    const scoreNum = parseFloat(gradeScoreStr);
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      setGradeFormError(t("staffFin.grade.error.score"));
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
        title: t("staffFin.success.title"),
        description: t("staffFin.grade.saved"),
      });
      setGradeModalVisible(false);
      await loadGradesForStudent(selectedStudentForGrade);
    } catch (err: any) {
      setGradeFormError(err?.message || t("staffFin.grade.error.save"));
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
        accessibilityLabel={t("staffFin.metricA11y", {
          label: opts.label,
          value: opts.value,
        })}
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
            title: t("staffFin.finance.title"),
            subtitle: t("staffFin.finance.subtitle"),
            ctaLabel: t("staffFin.finance.cta"),
            ctaA11y: t("staffFin.finance.ctaA11y"),
            onPressCta: handleOpenCreateInvoice,
            secondaryAction: {
              label: t("staffFin.bulk.label"),
              a11y: t("staffFin.bulk.a11y"),
              icon: "layers-outline",
              onPress: () => setBulkInvoiceSheetOpen(true),
            },
            tertiaryAction: {
              label: t("staffFin.export.label"),
              a11y: t("staffFin.export.a11y"),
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
                accessibilityLabel={t("staffFin.feedback.close")}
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
                  label: t("staffFin.metric.waiting"),
                  icon: "hourglass-outline",
                  trendText: t("staffFin.metric.priority"),
                  onPress: () => setInvoiceFilter("WAITING"),
                })}
                {renderDesktopMetricCard({
                  tone: "iceBlue",
                  value: String(unpaidInvoices.length),
                  label: t("staffFin.metric.unpaid"),
                  icon: "time-outline",
                  trendText: t("staffFin.metric.awaiting"),
                  onPress: () => setInvoiceFilter("UNPAID"),
                })}
                {renderDesktopMetricCard({
                  tone: "mint",
                  value: formatRupiah(totalCollected),
                  label: t("staffFin.metric.collected"),
                  icon: "checkmark-circle-outline",
                  trendText: t("staffFin.metric.paidCount", {
                    count: String(paidInvoices.length),
                  }),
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
                    label={t("staffFin.metric.waiting")}
                    icon="hourglass-outline"
                    trendText={t("staffFin.metric.priority")}
                    onPress={() => setInvoiceFilter("WAITING")}
                    style={styles.statCardItemMobile}
                  />
                  <PastelStatCard
                    tone="iceBlue"
                    value={String(unpaidInvoices.length)}
                    label={t("staffFin.metric.unpaid")}
                    icon="time-outline"
                    trendText={t("staffFin.metric.awaiting")}
                    onPress={() => setInvoiceFilter("UNPAID")}
                    style={styles.statCardItemMobile}
                  />
                  <PastelStatCard
                    tone="mint"
                    value={formatRupiah(totalCollected)}
                    label={t("staffFin.metric.collected")}
                    icon="checkmark-circle-outline"
                    trendText={t("staffFin.metric.paidCount", {
                      count: String(paidInvoices.length),
                    })}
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
                label={t("staffFin.metric.waiting")}
                selected={invoiceFilter === "WAITING"}
                onPress={() => setInvoiceFilter("WAITING")}
                count={waitingInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={t("staffFin.filter.waitingA11y", {
                  count: String(waitingInvoices.length),
                })}
              />
              <Chip
                label={t("staffFin.metric.unpaid")}
                selected={invoiceFilter === "UNPAID"}
                onPress={() => setInvoiceFilter("UNPAID")}
                count={unpaidInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={t("staffFin.filter.unpaidA11y", {
                  count: String(unpaidInvoices.length),
                })}
              />
              <Chip
                label={t("staffFin.filter.paid")}
                selected={invoiceFilter === "PAID"}
                onPress={() => setInvoiceFilter("PAID")}
                count={paidInvoices.length}
                style={styles.filterChip}
                accessibilityLabel={t("staffFin.filter.paidA11y", {
                  count: String(paidInvoices.length),
                })}
              />
              <Chip
                label={t("staffFin.filter.all")}
                selected={invoiceFilter === "ALL"}
                onPress={() => setInvoiceFilter("ALL")}
                count={invoices.length}
                style={styles.filterChip}
                accessibilityLabel={t("staffFin.filter.allA11y", {
                  count: String(invoices.length),
                })}
              />
            </ScrollView>
          </View>

          {/* Daftar Tagihan */}
          {invoicesLoading && !invoicesRefreshing ? (
            <StateView type="loading" message={t("staffFin.loading.invoices")} />
          ) : invoicesError ? (
            <StateView
              type="error"
              title={t("staffFin.error.invoicesTitle")}
              message={invoicesError}
              actionLabel={t("staffFin.retry")}
              onAction={() => loadInvoices()}
            />
          ) : filteredInvoices.length === 0 ? (
            <StateView
              type="empty"
              title={
                invoiceFilter === "WAITING"
                  ? t("staffFin.empty.waitingTitle")
                  : t("staffFin.empty.noneTitle")
              }
              message={
                invoiceFilter === "WAITING"
                  ? t("staffFin.empty.waitingBody")
                  : t("staffFin.empty.noneBody")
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
                      ? { label: t("staffFin.status.paid"), variant: "success" }
                      : inv.status === InvoiceStatus.WAITING_VERIFICATION
                      ? { label: t("staffFin.status.verify"), variant: "warning" }
                      : inv.status === InvoiceStatus.OVERDUE
                      ? { label: t("staffFin.status.overdue"), variant: "danger" }
                      : inv.status === InvoiceStatus.REJECTED
                      ? { label: t("staffFin.status.rejected"), variant: "danger" }
                      : { label: t("staffFin.status.unpaid"), variant: "neutral" };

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
                            {inv.student_name || t("staffFin.studentFallback")}
                            {inv.class_name
                              ? t("staffFin.invoice.classSuffix", {
                                  name: inv.class_name,
                                })
                              : ""}
                          </Text>
                        </View>
                        <Badge label={badgeMeta.label} variant={badgeMeta.variant} />
                      </View>

                      <View style={styles.invoiceAmountRow}>
                        <Text style={styles.invoiceAmountText}>
                          {formatRupiah(inv.amount)}
                        </Text>
                        <Text style={styles.invoiceDueText} numberOfLines={1}>
                          {t("staffFin.invoice.due", {
                            date: formatWibDate(inv.due_date, language),
                          })}
                        </Text>
                      </View>

                      {isWaiting && (
                        <View style={styles.verificationBox}>
                          <Separator style={styles.verifySeparator} />
                          <View style={styles.proofSummaryRow}>
                            <View style={styles.proofSummaryTextCol}>
                              <Text style={styles.proofMethodText} numberOfLines={1}>
                                {inv.payment_method ||
                                  t("staffFin.invoice.bankTransfer")}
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
                              accessibilityLabel={t(
                                "staffFin.invoice.viewProofA11y",
                                { title: inv.title }
                              )}
                            >
                              <Ionicons
                                name="receipt-outline"
                                size={15}
                                color={bento.iceBlueText}
                              />
                              <Text style={styles.viewProofText}>
                                {t("staffFin.invoice.viewProof")}
                              </Text>
                            </SpringPressable>
                          </View>

                          <View style={styles.verifyActionsRow}>
                            <Button
                              title={t("staffFin.invoice.reject")}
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
                              accessibilityLabel={t(
                                "staffFin.invoice.rejectA11y",
                                { title: inv.title }
                              )}
                              style={styles.rejectBtn}
                              textStyle={styles.rejectBtnText}
                            />
                            <Button
                              title={t("staffFin.invoice.approve")}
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
                              accessibilityLabel={t(
                                "staffFin.invoice.approveA11y",
                                { title: inv.title }
                              )}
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
                            {t("staffFin.invoice.receiptNo", {
                              no: inv.receipt_no ?? "-",
                            })}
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
            title={t("staffFin.proof.title")}
            variant="floating"
          >
            {proofSheetInvoice && (
              <View style={styles.sheetBody}>
                {Boolean(proofActionError) && (
                  <Alert
                    variant="destructive"
                    title={t("staffFin.alert.problem")}
                    description={proofActionError!}
                    style={styles.feedbackAlert}
                  />
                )}
                <View style={styles.proofSheetSummary}>
                  <Text style={styles.proofSheetTitle}>
                    {proofSheetInvoice.title}
                  </Text>
                  <Text style={styles.proofSheetSub}>
                    {proofSheetInvoice.student_name ||
                      t("staffFin.studentFallback")}
                    {proofSheetInvoice.class_name
                      ? t("staffFin.invoice.classSuffix", {
                          name: proofSheetInvoice.class_name,
                        })
                      : ""}
                  </Text>
                  <Separator style={styles.receiptDivider} />
                  <Text style={styles.receiptLabel}>
                    {t("staffFin.proof.amount")}
                  </Text>
                  <Text style={styles.receiptValueHighlight}>
                    {formatRupiah(proofSheetInvoice.amount)}
                  </Text>
                </View>

                <View style={styles.proofMetaList}>
                  <View style={styles.proofMetaRow}>
                    <Text style={styles.proofMetaKey}>
                      {t("staffFin.proof.method")}
                    </Text>
                    <Text style={styles.proofMetaVal}>
                      {proofSheetInvoice.payment_method ||
                        t("staffFin.invoice.bankTransfer")}
                    </Text>
                  </View>
                  {Boolean(proofSheetInvoice.payment_ref) && (
                    <>
                      <Separator style={styles.proofMetaDivider} />
                      <View style={styles.proofMetaRow}>
                        <Text style={styles.proofMetaKey}>
                          {t("staffFin.proof.ref")}
                        </Text>
                        <View style={styles.proofMetaRefRow}>
                          <Text style={styles.proofMetaVal}>
                            {proofSheetInvoice.payment_ref}
                          </Text>
                          <MorphingCopyButton
                            value={proofSheetInvoice.payment_ref!}
                            compact
                            accessibilityLabel={t("staffFin.proof.copyRefA11y")}
                          />
                        </View>
                      </View>
                    </>
                  )}
                  {Boolean(proofSheetInvoice.proof_note) && (
                    <>
                      <Separator style={styles.proofMetaDivider} />
                      <View style={styles.proofMetaRow}>
                        <Text style={styles.proofMetaKey}>
                          {t("staffFin.proof.guardianNote")}
                        </Text>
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
                          setProofActionError(t("staffFin.proof.invalid"));
                          return;
                        }
                        setPreviewAttachmentUrl(proofUrl);
                      }}
                      style={styles.openProofLinkBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t("staffFin.proof.openA11y")}
                    >
                      <Ionicons
                        name="document-attach-outline"
                        size={16}
                        color={bento.iceBlueText}
                      />
                      <Text style={styles.openProofLinkText}>
                        {t("staffFin.proof.open")}
                      </Text>
                    </SpringPressable>
                  )}
                </View>

                <View style={styles.verifyActionsRow}>
                  <Button
                    title={t("staffFin.invoice.reject")}
                    variant="outline"
                    onPress={() => handleRejectPayment(proofSheetInvoice)}
                    disabled={actionLoadingId === proofSheetInvoice.id}
                    style={styles.rejectBtn}
                    textStyle={styles.rejectBtnText}
                  />
                  <Button
                    title={t("staffFin.invoice.approve")}
                    variant="default"
                    onPress={() => handleVerifyPaid(proofSheetInvoice)}
                    disabled={actionLoadingId === proofSheetInvoice.id}
                    loading={actionLoadingId === proofSheetInvoice.id}
                    accessibilityLabel={t("staffFin.invoice.approveA11y", {
                      title: proofSheetInvoice.title,
                    })}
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
            title={t("staffFin.reject.sheetTitle")}
            variant="floating"
          >
            {rejectInvoiceTarget && (
              <View style={styles.sheetBody}>
                {Boolean(rejectInvoiceError) && (
                  <Alert
                    variant="destructive"
                    title={t("staffFin.alert.problem")}
                    description={rejectInvoiceError!}
                    style={styles.feedbackAlert}
                  />
                )}
                <View style={styles.proofSheetSummary}>
                  <Text style={styles.proofSheetTitle}>
                    {rejectInvoiceTarget.title}
                  </Text>
                  <Text style={styles.proofSheetSub}>
                    {rejectInvoiceTarget.student_name ||
                      t("staffFin.studentFallback")}{" "}
                    · {formatRupiah(rejectInvoiceTarget.amount)}
                  </Text>
                </View>

                <Label>{t("staffFin.reject.noteLabel")}</Label>
                <Input
                  value={rejectInvoiceNotes}
                  onChangeText={setRejectInvoiceNotes}
                  placeholder={t("staffFin.reject.notePlaceholder")}
                  multiline
                  numberOfLines={3}
                  accessibilityLabel={t("staffFin.reject.noteA11y")}
                />

                <View style={styles.verifyActionsRow}>
                  <Button
                    title={t("common.cancel")}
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
                        ? t("staffFin.reject.processing")
                        : t("staffFin.reject.confirm")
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
            title={t("staffFin.invoice.sheetTitle")}
            variant="floating"
          >
            <View style={styles.sheetBody}>
              {Boolean(invoiceFormError) && (
                <View style={styles.formErrorBox}>
                  <Ionicons name="alert-circle" size={18} color={shadcn.status.danger.text} />
                  <Text style={styles.formErrorText}>{invoiceFormError}</Text>
                </View>
              )}

              <Label required>{t("staffFin.invoice.studentLabel")}</Label>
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
                      accessibilityLabel={t("staffFin.invoice.studentA11y", {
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
                        {st.full_name} (
                        {st.class_name || t("staffFin.studentFallback")})
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>

              <Label required>{t("staffFin.invoice.titleLabel")}</Label>
              <Input
                value={invoiceTitle}
                onChangeText={setInvoiceTitle}
                placeholder={t("staffFin.invoice.titlePlaceholder")}
                accessibilityLabel={t("staffFin.invoice.titleA11y")}
              />

              <Label required>{t("staffFin.invoice.amountLabel")}</Label>
              <Input
                value={invoiceAmountStr}
                onChangeText={setInvoiceAmountStr}
                keyboardType="numeric"
                placeholder="250000"
                accessibilityLabel={t("staffFin.invoice.amountA11y")}
              />

              <Label required>{t("staffFin.invoice.dueLabel")}</Label>
              <Input
                value={invoiceDueDate}
                onChangeText={setInvoiceDueDate}
                placeholder="2026-12-10"
                accessibilityLabel={t("staffFin.invoice.dueA11y")}
              />

              <Label>{t("staffFin.invoice.descLabel")}</Label>
              <Input
                value={invoiceDescription}
                onChangeText={setInvoiceDescription}
                placeholder={t("staffFin.invoice.descPlaceholder")}
                accessibilityLabel={t("staffFin.invoice.descA11y")}
              />

              <Button
                title={
                  creatingInvoice
                    ? t("staffFin.invoice.submitting")
                    : t("staffFin.invoice.submit")
                }
                onPress={handleCreateInvoice}
                variant="default"
                loading={creatingInvoice}
                accessibilityLabel={t("staffFin.invoice.submitA11y")}
                style={styles.sheetSubmitBtn}
              />
            </View>
          </Sheet>

          {/* Pop-up Card Kuitansi Terbit */}
          <Sheet
            visible={Boolean(verifiedReceipt)}
            onClose={() => setVerifiedReceipt(null)}
            title={t("staffFin.receipt.title")}
            variant="floating"
          >
            {verifiedReceipt && (
              <View style={styles.receiptSheetBody}>
                <View style={styles.receiptIconCircle}>
                  <Ionicons name="checkmark-done" size={28} color={shadcn.status.success.text} />
                </View>
                <Text style={styles.receiptSheetTitle}>
                  {t("staffFin.receipt.successTitle")}
                </Text>
                <Text style={styles.receiptSheetSub}>
                  {t("staffFin.receipt.successBody")}
                </Text>

                <View style={styles.receiptDetailCard}>
                  <Text style={styles.receiptLabel}>
                    {t("staffFin.receipt.numberLabel")}
                  </Text>
                  <Text style={styles.receiptValueHighlight}>
                    {verifiedReceipt.receiptNo}
                  </Text>
                  <Separator style={styles.receiptDivider} />
                  <Text style={styles.receiptLabel}>
                    {t("staffFin.receipt.studentLabel")}
                  </Text>
                  <Text style={styles.receiptValue}>{verifiedReceipt.studentName}</Text>
                  <Text style={styles.receiptLabel}>
                    {t("staffFin.receipt.amountLabel")}
                  </Text>
                  <Text style={styles.receiptValue}>
                    {formatRupiah(verifiedReceipt.amount)}
                  </Text>
                </View>

                <Button
                  title={t("staffFin.receipt.done")}
                  onPress={() => setVerifiedReceipt(null)}
                  variant="default"
                  accessibilityLabel={t("staffFin.receipt.closeA11y")}
                  style={styles.sheetSubmitBtn}
                />
              </View>
            )}
          </Sheet>

          {/* Sheet Ekspor Buku Kas SPP (.xlsx) */}
          <Sheet
            visible={exportFinanceSheetOpen}
            onClose={() => !exportingFinance && setExportFinanceSheetOpen(false)}
            title={t("staffFin.export.sheetTitle")}
            variant="floating"
          >
            <View style={styles.sheetBody}>
              <Label>{t("staffFin.export.periodLabel")}</Label>
              <View style={styles.exportToggleRow}>
                <Chip
                  label={t("staffFin.export.allPeriods")}
                  selected={!exportFinanceUseMonth}
                  onPress={() => setExportFinanceUseMonth(false)}
                  accessibilityLabel={t("staffFin.export.allPeriodsA11y")}
                />
                <Chip
                  label={t("staffFin.export.monthly")}
                  selected={exportFinanceUseMonth}
                  onPress={() => setExportFinanceUseMonth(true)}
                  accessibilityLabel={t("staffFin.export.monthlyA11y")}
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
                    accessibilityLabel={t("staffFin.export.prevMonth")}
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
                    accessibilityLabel={t("staffFin.export.nextMonth")}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={shadcn.foreground}
                    />
                  </SpringPressable>
                </View>
              )}

              <Label>{t("staffFin.export.statusLabel")}</Label>
              <View style={styles.exportStatusWrap}>
                {(
                  [
                    { value: "", label: t("staffFin.export.statusAll") },
                    { value: InvoiceStatus.PAID, label: t("staffFin.filter.paid") },
                    {
                      value: InvoiceStatus.WAITING_VERIFICATION,
                      label: t("staffFin.export.statusWaiting"),
                    },
                    {
                      value: InvoiceStatus.UNPAID,
                      label: t("staffFin.export.statusUnpaid"),
                    },
                    {
                      value: InvoiceStatus.OVERDUE,
                      label: t("staffFin.status.overdue"),
                    },
                    {
                      value: InvoiceStatus.REJECTED,
                      label: t("staffFin.status.rejected"),
                    },
                  ] as Array<{ value: "" | InvoiceStatus; label: string }>
                ).map((item) => (
                  <Chip
                    key={item.value || "ALL"}
                    label={item.label}
                    selected={exportFinanceStatus === item.value}
                    onPress={() => setExportFinanceStatus(item.value)}
                    accessibilityLabel={t(
                      "staffFin.export.statusFilterA11y",
                      { label: item.label }
                    )}
                  />
                ))}
              </View>

              {Boolean(exportFinanceError) && (
                <Alert
                  variant="destructive"
                  title={t("staffFin.export.downloadError")}
                  description={exportFinanceError!}
                />
              )}

              {Boolean(exportFinanceSuccess) && (
                <Alert
                  variant="info"
                  title={t("staffFin.export.success")}
                  description={exportFinanceSuccess!}
                />
              )}

              <Button
                title={
                  exportingFinance
                    ? t("staffFin.export.preparing")
                    : t("staffFin.export.download")
                }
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
                title: t("staffFin.bulk.createdTitle"),
                description: t("staffFin.bulk.createdBody", {
                  created: String(res.created_count),
                  skipped: String(res.skipped_count),
                }),
              });
              await loadInvoices(true);
            }}
          />

          <AttachmentViewerModal
            url={previewAttachmentUrl}
            title={t("staffFin.proof.sheetTitle")}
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
          className:
            activeGradeStudent.class_name ||
            t("staffFin.teacher.classFallback"),
          homeroomTeacher:
            activeGradeStudent.homeroom_teacher_name ||
            user?.name ||
            t("staffFin.teacher.homeroomFallback"),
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
          title: t("staffFin.academic.title"),
          subtitle: t("staffFin.academic.subtitle"),
          ctaLabel:
            teacherMode === "ASSIGNMENTS"
              ? t("staffFin.academic.ctaAssignment")
              : t("staffFin.academic.ctaGrade"),
          ctaA11y:
            teacherMode === "ASSIGNMENTS"
              ? t("staffFin.academic.ctaAssignmentA11y")
              : t("staffFin.academic.ctaGradeA11y"),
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
              accessibilityLabel={t("staffFin.feedback.close")}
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
                  accessibilityLabel={t("staffFin.classFilterA11y", {
                    name: cls.name,
                  })}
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
                label: t("staffFin.tab.assignments"),
                count: filteredAssignments.length,
              },
              {
                value: "GRADES",
                label: t("staffFin.tab.grades"),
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
                  <StateView
                    type="loading"
                    message={t("staffFin.loading.assignments")}
                  />
                ) : assignmentsError ? (
                  <StateView
                    type="error"
                    title={t("staffFin.error.assignmentsTitle")}
                    message={assignmentsError}
                    actionLabel={t("staffFin.retry")}
                    onAction={() => loadAssignments()}
                  />
                ) : filteredAssignments.length === 0 ? (
                  <StateView
                    type="empty"
                    title={t("staffFin.empty.assignmentsTitle")}
                    message={t("staffFin.empty.assignmentsBody")}
                    actionLabel={t("staffFin.empty.assignmentsAction")}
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
                                {t("staffFin.assignment.meta", {
                                  class: className,
                                  date: formatWibDate(item.due_date, language),
                                })}
                              </Text>
                            </View>
                          </View>

                          <Separator style={styles.actionsSeparator} />

                          <View style={styles.assignmentCtaRow}>
                            <Button
                              title={t("staffFin.assignment.detail")}
                              variant="outline"
                              size="sm"
                              onPress={() => setSelectedAssignment(item)}
                              accessibilityLabel={t(
                                "staffFin.assignment.detailA11y",
                                { title: item.title }
                              )}
                              style={styles.assignmentCtaBtn}
                            />
                            <Button
                              title={t("staffFin.assignment.delete")}
                              variant="outline"
                              size="sm"
                              onPress={() => handleOpenDeleteAssignment(item)}
                              accessibilityLabel={t(
                                "staffFin.assignment.deleteA11y",
                                { title: item.title }
                              )}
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
                <Label>{t("staffFin.grade.studentLabel")}</Label>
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
                        accessibilityLabel={t("staffFin.grade.studentA11y", {
                          name: st.full_name,
                        })}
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
                          {st.full_name} (
                        {st.class_name || t("staffFin.studentFallback")})
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </ScrollView>

                {avgGradeScore !== null && (
                  <View style={styles.gradeSummaryStrip}>
                    <View style={styles.gradeSummaryCol}>
                      <Text style={styles.gradeSummaryLabel}>
                        {t("staffFin.grade.average")}
                      </Text>
                      <Text style={styles.gradeSummaryValue}>{avgGradeScore}</Text>
                    </View>
                    <View style={styles.gradeSummaryCol}>
                      <Text style={styles.gradeSummaryLabel}>
                        {t("staffFin.grade.total")}
                      </Text>
                      <Text style={styles.gradeSummaryValue}>
                        {t("staffFin.grade.totalValue", {
                          count: String(grades.length),
                          subjects: String(subjectReportRows.length),
                        })}
                      </Text>
                    </View>
                    {teacherReportPdfData && (
                      <SpringPressable
                        onPress={() => setReportSheetOpen(true)}
                        style={styles.reportPdfPill}
                        accessibilityRole="button"
                        accessibilityLabel={t("staffFin.grade.reportA11y")}
                      >
                        <Ionicons
                          name="document-text-outline"
                          size={15}
                          color={bento.obsidianForeground}
                        />
                        <Text style={styles.reportPdfPillText}>
                          {t("staffFin.grade.report")}
                        </Text>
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
                      {
                        key: "ALL",
                        label: t("staffFin.grade.filterAll"),
                        count: grades.length,
                      },
                      {
                        key: AssessmentType.UH,
                        label: t("staffFin.grade.filterUh"),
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
                      accessibilityLabel={t("staffFin.grade.filterA11y", {
                        label: opt.label,
                        count: String(opt.count),
                      })}
                    />
                  ))}
                </ScrollView>

                {gradesLoading ? (
                  <StateView
                    type="loading"
                    message={t("staffFin.loading.grades")}
                  />
                ) : filteredExamGrades.length === 0 ? (
                  <StateView
                    type="empty"
                    title={t("staffFin.empty.gradesTitle")}
                    message={
                      gradeTypeFilter === "ALL"
                        ? t("staffFin.empty.gradesBody")
                        : t("staffFin.empty.gradesBodyType", {
                            type: gradeTypeLabel(gradeTypeFilter),
                          })
                    }
                    actionLabel={t("staffFin.empty.gradesAction")}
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
                                  {t("staffFin.grade.meta", {
                                    semester: String(gr.semester),
                                    year: gr.academic_year,
                                  })}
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
          title={t("staffFin.assignmentSheet.title")}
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
                {t("staffFin.assignmentSheet.due", {
                  date: formatWibDate(selectedAssignment.due_date, language),
                })}
              </Text>
              <Separator style={styles.receiptDivider} />
              <Text style={styles.detailSheetDesc}>{selectedAssignment.description}</Text>

              <View style={styles.detailSheetActionsRow}>
                <Button
                  title={t("staffFin.assignment.delete")}
                  variant="outline"
                  onPress={() => handleOpenDeleteAssignment(selectedAssignment)}
                  accessibilityLabel={t("staffFin.assignment.deleteA11y", {
                    title: selectedAssignment.title,
                  })}
                  style={[styles.assignmentCtaBtn, styles.assignmentDeleteBtn]}
                  textStyle={styles.assignmentDeleteBtnText}
                />
                <Button
                  title={t("common.close")}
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
          title={t("staffFin.delete.title")}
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
                  {t("staffFin.delete.subject", {
                    subject: deleteAssignmentTarget.subject,
                  })}
                </Text>
                <Text style={styles.deleteSummaryMeta}>
                  {t("staffFin.assignmentSheet.due", {
                    date: formatWibDate(deleteAssignmentTarget.due_date, language),
                  })}
                </Text>
              </View>

              <Text style={styles.deleteConfirmHint}>
                {t("staffFin.delete.hint")}
              </Text>

              <View style={styles.verifyActionsRow}>
                <Button
                  title={t("common.cancel")}
                  variant="outline"
                  onPress={handleCloseDeleteAssignment}
                  disabled={deletingAssignment}
                  style={styles.assignmentCtaBtn}
                />
                <Button
                  title={
                    deletingAssignment
                      ? t("staffFin.delete.deleting")
                      : t("staffFin.delete.confirm")
                  }
                  variant="destructive"
                  loading={deletingAssignment}
                  onPress={handleConfirmDeleteAssignment}
                  accessibilityLabel={t("staffFin.delete.confirmA11y", {
                    title: deleteAssignmentTarget.title,
                  })}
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
          title={t("staffFin.assignment.createTitle")}
          variant="floating"
        >
          <View style={styles.sheetBody}>
            {Boolean(assignmentFormError) && (
              <View style={styles.formErrorBox}>
                <Ionicons name="alert-circle" size={18} color={shadcn.status.danger.text} />
                <Text style={styles.formErrorText}>{assignmentFormError}</Text>
              </View>
            )}

            <Label required>{t("staffFin.assignment.classLabel")}</Label>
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
                      accessibilityLabel={t(
                        "staffFin.assignment.classA11y",
                        { name: cls.name }
                      )}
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

            <Label required>{t("staffFin.assignment.subjectLabel")}</Label>
            <Input
              value={assignmentSubject}
              onChangeText={setAssignmentSubject}
              placeholder={t("staffFin.assignment.subjectPlaceholder")}
              accessibilityLabel={t("staffFin.assignment.subjectA11y")}
            />

            <Label required>{t("staffFin.assignment.titleLabel")}</Label>
            <Input
              value={assignmentTitle}
              onChangeText={setAssignmentTitle}
              placeholder={t("staffFin.assignment.titlePlaceholder")}
              accessibilityLabel={t("staffFin.assignment.titleA11y")}
            />

            <Label required>{t("staffFin.assignment.dueLabel")}</Label>
            <Input
              value={assignmentDueDate}
              onChangeText={setAssignmentDueDate}
              placeholder="2026-12-06"
              accessibilityLabel={t("staffFin.assignment.dueA11y")}
            />

            <Label>{t("staffFin.assignment.descLabel")}</Label>
            <Input
              value={assignmentDescription}
              onChangeText={setAssignmentDescription}
              multiline
              numberOfLines={3}
              placeholder={t("staffFin.assignment.descPlaceholder")}
              accessibilityLabel={t("staffFin.assignment.descA11y")}
            />

            <Button
              title={
                creatingAssignment
                  ? t("staffFin.assignment.saving")
                  : t("staffFin.assignment.submit")
              }
              onPress={handleCreateAssignment}
              variant="default"
              loading={creatingAssignment}
              accessibilityLabel={t("staffFin.assignment.submitA11y")}
              style={styles.sheetSubmitBtn}
            />
          </View>
        </Sheet>

        {/* Floating Card Tambah Nilai Ujian (Teacher) */}
        <Sheet
          visible={gradeModalVisible}
          onClose={() => setGradeModalVisible(false)}
          title={t("staffFin.grade.sheetTitle")}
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
                    {t("staffFin.grade.target", {
                      name: targetSt.full_name,
                    })}
                    {targetSt.class_name
                      ? t("staffFin.grade.targetClass", {
                          name: targetSt.class_name,
                        })
                      : ""}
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

            <Label required>{t("staffFin.grade.typeLabel")}</Label>
            <Tabs
              value={gradeAssessmentType}
              onValueChange={(val) => setGradeAssessmentType(val as AssessmentType)}
              items={[
                {
                  value: AssessmentType.UH,
                  label: t("staffFin.grade.typeUhTab"),
                },
                { value: AssessmentType.UTS, label: "UTS" },
                { value: AssessmentType.UAS, label: "UAS" },
              ]}
            />

            <Label required>{t("staffFin.grade.subjectLabel")}</Label>
            <Input
              value={gradeSubject}
              onChangeText={setGradeSubject}
              placeholder={t("staffFin.grade.subjectPlaceholder")}
              accessibilityLabel={t("staffFin.grade.subjectA11y")}
            />

            <Label>{t("staffFin.grade.titleLabel")}</Label>
            <Input
              value={gradeAssessmentTitle}
              onChangeText={setGradeAssessmentTitle}
              placeholder={
                gradeAssessmentType === AssessmentType.UH
                  ? t("staffFin.grade.titlePlaceholderUh")
                  : gradeAssessmentType === AssessmentType.UTS
                  ? t("staffFin.grade.titlePlaceholderUts")
                  : t("staffFin.grade.titlePlaceholderUas")
              }
              accessibilityLabel={t("staffFin.grade.titleA11y")}
            />

            <Label required>{t("staffFin.grade.scoreLabel")}</Label>
            <Input
              value={gradeScoreStr}
              onChangeText={setGradeScoreStr}
              keyboardType="numeric"
              placeholder="85"
              accessibilityLabel={t("staffFin.grade.scoreA11y")}
            />

            <View style={styles.inputDoubleRow}>
              <View style={styles.inputDoubleCol}>
                <Label required>{t("staffFin.grade.semesterLabel")}</Label>
                <Input
                  value={String(gradeSemester)}
                  onChangeText={(val) => setGradeSemester(parseInt(val, 10) || 1)}
                  keyboardType="numeric"
                  accessibilityLabel={t("staffFin.grade.semesterA11y")}
                />
              </View>
              <View style={styles.inputDoubleCol}>
                <Label required>{t("staffFin.grade.yearLabel")}</Label>
                <Input
                  value={gradeAcademicYear}
                  onChangeText={setGradeAcademicYear}
                  placeholder="2026/2027"
                  accessibilityLabel={t("staffFin.grade.yearA11y")}
                />
              </View>
            </View>

            <Label>{t("staffFin.grade.notesLabel")}</Label>
            <Input
              value={gradeNotes}
              onChangeText={setGradeNotes}
              multiline
              numberOfLines={3}
              placeholder={t("staffFin.grade.notesPlaceholder")}
              accessibilityLabel={t("staffFin.grade.notesA11y")}
            />

            <Button
              title={
                creatingGrade
                  ? t("staffFin.assignment.saving")
                  : t("staffFin.grade.submit")
              }
              onPress={handleCreateGrade}
              variant="default"
              loading={creatingGrade}
              accessibilityLabel={t("staffFin.grade.submitA11y")}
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
    fontVariant: ["tabular-nums"],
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
    fontSize: 12,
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
