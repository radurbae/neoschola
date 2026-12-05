import { z } from "zod";

// ==========================================
// 1. Enums & Core Constants
// ==========================================

export const Role = {
  GUARDIAN: "GUARDIAN",
  TEACHER: "TEACHER",
  ADMIN: "ADMIN",
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const RoleSchema = z.nativeEnum(Role);

export const AttendanceStatus = {
  HADIR: "HADIR",
  SAKIT: "SAKIT",
  IZIN: "IZIN",
  ALPA: "ALPA",
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];
export const AttendanceStatusSchema = z.nativeEnum(AttendanceStatus);

export const LeaveType = {
  SAKIT: "SAKIT",
  IZIN: "IZIN",
} as const;
export type LeaveType = (typeof LeaveType)[keyof typeof LeaveType];
export const LeaveTypeSchema = z.nativeEnum(LeaveType);

export const LeaveStatus = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type LeaveStatus = (typeof LeaveStatus)[keyof typeof LeaveStatus];
export const LeaveStatusSchema = z.nativeEnum(LeaveStatus);

export const AnnouncementCategory = {
  DARURAT: "DARURAT",
  SEKOLAH: "SEKOLAH",
  KELAS: "KELAS",
  KEGIATAN: "KEGIATAN",
} as const;
export type AnnouncementCategory = (typeof AnnouncementCategory)[keyof typeof AnnouncementCategory];
export const AnnouncementCategorySchema = z.nativeEnum(AnnouncementCategory);

export const InvoiceStatus = {
  UNPAID: "UNPAID",
  WAITING_VERIFICATION: "WAITING_VERIFICATION",
  PAID: "PAID",
  OVERDUE: "OVERDUE",
  REJECTED: "REJECTED",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];
export const InvoiceStatusSchema = z.nativeEnum(InvoiceStatus);

export const DayOfWeek = {
  SENIN: "SENIN",
  SELASA: "SELASA",
  RABU: "RABU",
  KAMIS: "KAMIS",
  JUMAT: "JUMAT",
  SABTU: "SABTU",
} as const;
export type DayOfWeek = (typeof DayOfWeek)[keyof typeof DayOfWeek];
export const DayOfWeekSchema = z.nativeEnum(DayOfWeek);

export const NotificationType = {
  PRESENSI: "PRESENSI",
  IZIN: "IZIN",
  PENGUMUMAN: "PENGUMUMAN",
  PESAN: "PESAN",
  TAGIHAN: "TAGIHAN",
  AKADEMIK: "AKADEMIK",
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
export const NotificationTypeSchema = z.nativeEnum(NotificationType);

// ==========================================
// 2. Base Entity Schemas
// ==========================================

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  role: RoleSchema,
  phone: z.string().nullable().optional(),
  avatar_url: z.string().nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type User = z.infer<typeof UserSchema>;

export const ClassSchema = z.object({
  id: z.string(),
  name: z.string(),
  grade_level: z.number().int(),
  academic_year: z.string(),
  homeroom_teacher_id: z.string().nullable().optional(),
  created_at: z.string().optional(),
});
export type Class = z.infer<typeof ClassSchema>;

export const StudentSchema = z.object({
  id: z.string(),
  nis: z.string(),
  nisn: z.string(),
  full_name: z.string(),
  nickname: z.string(),
  class_id: z.string(),
  class_name: z.string().optional(),
  homeroom_teacher_id: z.string().nullable().optional(),
  homeroom_teacher_name: z.string().nullable().optional(),
  gender: z.enum(["L", "P"]),
  birth_date: z.string(),
  is_active: z.boolean(),
  created_at: z.string().optional(),
});
export type Student = z.infer<typeof StudentSchema>;

export const GuardianStudentSchema = z.object({
  id: z.string(),
  guardian_id: z.string(),
  student_id: z.string(),
  relationship: z.string(),
  is_primary: z.boolean(),
  created_at: z.string().optional(),
});
export type GuardianStudent = z.infer<typeof GuardianStudentSchema>;

export const AttendanceSchema = z.object({
  id: z.string(),
  student_id: z.string(),
  class_id: z.string(),
  date: z.string(),
  status: AttendanceStatusSchema,
  check_in_time: z.string().nullable().optional(),
  check_out_time: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  recorded_by: z.string().nullable().optional(),
  created_at: z.string().optional(),
});
export type Attendance = z.infer<typeof AttendanceSchema>;

export const LeaveRequestSchema = z.object({
  id: z.string(),
  student_id: z.string(),
  guardian_id: z.string(),
  leave_type: LeaveTypeSchema,
  start_date: z.string(),
  end_date: z.string(),
  reason: z.string(),
  attachment_url: z.string().nullable().optional(),
  status: LeaveStatusSchema,
  reviewed_by: z.string().nullable().optional(),
  reviewed_at: z.string().nullable().optional(),
  review_notes: z.string().nullable().optional(),
  created_at: z.string().optional(),
  student_name: z.string().optional(),
  class_name: z.string().optional(),
  guardian_name: z.string().optional(),
});
export type LeaveRequest = z.infer<typeof LeaveRequestSchema>;

export const ScheduleSchema = z.object({
  id: z.string(),
  class_id: z.string(),
  class_name: z.string().optional(),
  day_of_week: DayOfWeekSchema,
  start_time: z.string(),
  end_time: z.string(),
  subject: z.string(),
  teacher_id: z.string().nullable().optional(),
  teacher_name: z.string(),
  room: z.string(),
  created_at: z.string().optional(),
});
export type Schedule = z.infer<typeof ScheduleSchema>;

export const AssignmentSchema = z.object({
  id: z.string(),
  class_id: z.string(),
  title: z.string(),
  description: z.string(),
  subject: z.string(),
  due_date: z.string(),
  assigned_by: z.string(),
  created_at: z.string().optional(),
  assigned_by_name: z.string().optional(),
});
export type Assignment = z.infer<typeof AssignmentSchema>;

export const AssessmentType = {
  UH: "UH",
  UTS: "UTS",
  UAS: "UAS",
} as const;
export type AssessmentType = (typeof AssessmentType)[keyof typeof AssessmentType];
export const AssessmentTypeSchema = z.enum(["UH", "UTS", "UAS"]);

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  UH: "Ujian Harian",
  UTS: "UTS",
  UAS: "UAS",
};

export const GradeNoteSchema = z.object({
  id: z.string(),
  student_id: z.string(),
  subject: z.string(),
  assessment_type: AssessmentTypeSchema.default("UH"),
  assessment_title: z.string().nullable().optional(),
  semester: z.number().int(),
  academic_year: z.string(),
  score: z.number(),
  notes: z.string().nullable().optional(),
  teacher_id: z.string(),
  created_at: z.string().optional(),
  teacher_name: z.string().optional(),
});
export type GradeNote = z.infer<typeof GradeNoteSchema>;

export const AnnouncementSchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  category: AnnouncementCategorySchema,
  target_role: z.enum(["ALL", "GUARDIAN", "TEACHER"]),
  class_id: z.string().nullable().optional(),
  class_name: z.string().nullable().optional(),
  is_pinned: z.boolean(),
  created_by: z.string(),
  created_by_name: z.string().optional(),
  created_at: z.string(),
  is_read: z.boolean().optional(),
  read_count: z.number().int().nonnegative().optional(),
  target_count: z.number().int().nonnegative().optional(),
});
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const MessageThreadSchema = z.object({
  id: z.string(),
  student_id: z.string(),
  guardian_id: z.string(),
  teacher_id: z.string(),
  subject: z.string(),
  last_message_at: z.string(),
  created_at: z.string(),
  student_name: z.string().optional(),
  guardian_name: z.string().optional(),
  teacher_name: z.string().optional(),
  unread_count: z.number().int().optional(),
  last_message: z.string().optional(),
});
export type MessageThread = z.infer<typeof MessageThreadSchema>;

export const MessageSchema = z.object({
  id: z.string(),
  thread_id: z.string(),
  sender_id: z.string(),
  sender_name: z.string().optional(),
  content: z.string(),
  is_read: z.boolean(),
  created_at: z.string(),
});
export type Message = z.infer<typeof MessageSchema>;

export const InvoiceSchema = z.object({
  id: z.string(),
  student_id: z.string(),
  student_name: z.string().optional(),
  class_name: z.string().optional(),
  title: z.string(),
  description: z.string().nullable().optional(),
  amount: z.number(),
  due_date: z.string(),
  status: InvoiceStatusSchema,
  payment_method: z.string().nullable().optional(),
  payment_ref: z.string().nullable().optional(),
  proof_note: z.string().nullable().optional(),
  payment_proof_url: z.string().nullable().optional(),
  receipt_no: z.string().nullable().optional(),
  paid_at: z.string().nullable().optional(),
  verified_by: z.string().nullable().optional(),
  verified_at: z.string().nullable().optional(),
  created_at: z.string(),
});
export type Invoice = z.infer<typeof InvoiceSchema>;

export const NotificationSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  title: z.string(),
  body: z.string(),
  type: NotificationTypeSchema,
  reference_id: z.string().nullable().optional(),
  is_read: z.boolean(),
  created_at: z.string(),
});
export type Notification = z.infer<typeof NotificationSchema>;

// ==========================================
// 3. API Request & Response DTOs
// ==========================================

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

// Auth
export const LoginRequestSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResponseSchema = z.object({
  token: z.string(),
  user: UserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const MeResponseSchema = z.object({
  user: UserSchema,
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

// School Configuration (Dynamic Pilot / Production Profile)
export const SchoolConfigSchema = z.object({
  school_name: z.string().min(2, "Nama sekolah minimal 2 karakter"),
  school_subtitle: z.string().nullable().optional(),
  bank_name: z.string().min(2, "Nama bank minimal 2 karakter"),
  bank_account_no: z.string().min(4, "Nomor rekening minimal 4 karakter"),
  bank_account_holder: z.string().min(2, "Nama pemilik rekening minimal 2 karakter"),
  receipt_footer_note: z.string().min(5, "Catatan kuitansi minimal 5 karakter"),
  is_demo_mode: z.boolean().default(false),
  updated_at: z.string().optional(),
});
export type SchoolConfig = z.infer<typeof SchoolConfigSchema>;

export const DEFAULT_SCHOOL_CONFIG: SchoolConfig = {
  school_name: "SDN Nusantara Harapan",
  school_subtitle: "Portal Akademik & Administrasi Sekolah",
  bank_name: "Bank Mandiri",
  bank_account_no: "137-00-1234567-8",
  bank_account_holder: "SDN Nusantara Harapan",
  receipt_footer_note:
    "Kuitansi digital ini merupakan bukti pembayaran resmi yang dicatat pada sistem informasi sekolah.",
  is_demo_mode: false,
};

export const UpdateSchoolConfigRequestSchema = z.object({
  school_name: z.string().trim().min(2, "Nama sekolah minimal 2 karakter").max(120),
  school_subtitle: z.string().trim().max(160).nullable().optional(),
  bank_name: z.string().trim().min(2, "Nama bank minimal 2 karakter").max(80),
  bank_account_no: z.string().trim().min(4, "Nomor rekening minimal 4 karakter").max(60),
  bank_account_holder: z
    .string()
    .trim()
    .min(2, "Nama pemilik rekening minimal 2 karakter")
    .max(120),
  receipt_footer_note: z
    .string()
    .trim()
    .min(5, "Catatan kuitansi minimal 5 karakter")
    .max(400),
});
export type UpdateSchoolConfigRequest = z.infer<typeof UpdateSchoolConfigRequestSchema>;

// Password Management
export const ChangePasswordRequestSchema = z.object({
  current_password: z.string().min(1, "Kata sandi saat ini wajib diisi"),
  new_password: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter")
    .max(128, "Kata sandi baru maksimal 128 karakter"),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const AdminResetPasswordRequestSchema = z
  .object({
    user_id: z.string().trim().min(1).optional(),
    email: z.string().trim().email("Format email tidak valid").optional(),
    new_password: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter")
      .max(128, "Kata sandi baru maksimal 128 karakter"),
  })
  .refine((data) => Boolean(data.user_id || data.email), {
    message: "user_id atau email akun target wajib diisi",
  });
export type AdminResetPasswordRequest = z.infer<typeof AdminResetPasswordRequestSchema>;

// Attendance Trends & Summary
export const AttendanceTrendPointSchema = z.object({
  label: z.string(),
  value: z.number(),
});
export type AttendanceTrendPoint = z.infer<typeof AttendanceTrendPointSchema>;

export const AttendanceTrendBucketSchema = z.object({
  points: z.array(AttendanceTrendPointSchema),
  percentage: z.number(),
  hadir: z.number().int(),
  total: z.number().int(),
});
export type AttendanceTrendBucket = z.infer<typeof AttendanceTrendBucketSchema>;

export const StudentAttendanceTrendsSchema = z.object({
  "7H": AttendanceTrendBucketSchema,
  "30H": AttendanceTrendBucketSchema,
  Sem: AttendanceTrendBucketSchema,
});
export type StudentAttendanceTrends = z.infer<typeof StudentAttendanceTrendsSchema>;

export const StaffAttendanceTrendPeriodSchema = z.object({
  points: z.array(AttendanceTrendPointSchema),
  percentage: z.number(),
  recorded_days: z.number().int(),
  hadir_records: z.number().int(),
  total_records: z.number().int(),
  callout: z.string(),
});
export type StaffAttendanceTrendPeriod = z.infer<typeof StaffAttendanceTrendPeriodSchema>;

export const StaffAttendanceSummaryResponseSchema = z.object({
  total_students: z.number().int(),
  today_date: z.string(),
  today: z.object({
    recorded: z.number().int(),
    hadir: z.number().int(),
    sakit: z.number().int(),
    izin: z.number().int(),
    alpa: z.number().int(),
    percentage: z.number().nullable(),
  }),
  periods: z.object({
    "1M": StaffAttendanceTrendPeriodSchema,
    "1B": StaffAttendanceTrendPeriodSchema,
  }),
});
export type StaffAttendanceSummaryResponse = z.infer<typeof StaffAttendanceSummaryResponseSchema>;

// Dashboard
export const StudentDashboardResponseSchema = z.object({
  student: StudentSchema,
  attendance_today: z
    .object({
      status: AttendanceStatusSchema,
      check_in_time: z.string().nullable().optional(),
      check_out_time: z.string().nullable().optional(),
    })
    .nullable(),
  attendance_summary: z.object({
    hadir: z.number().int(),
    sakit: z.number().int(),
    izin: z.number().int(),
    alpa: z.number().int(),
    percentage: z.number(),
  }),
  attendance_trends: StudentAttendanceTrendsSchema.optional(),
  schedules_today: z.array(ScheduleSchema),
  assignments_active: z.array(AssignmentSchema),
  unread_announcements_count: z.number().int(),
  unpaid_invoices_count: z.number().int(),
});
export type StudentDashboardResponse = z.infer<typeof StudentDashboardResponseSchema>;

// Attendance
export const BulkAttendanceItemSchema = z.object({
  student_id: z.string(),
  status: AttendanceStatusSchema,
  notes: z.string().optional().default(""),
});
export const BulkAttendanceRequestSchema = z.object({
  class_id: z.string(),
  date: z.string(),
  schedule_id: z.string().optional(),
  attendances: z.array(BulkAttendanceItemSchema),
  notify_guardians: z.boolean().default(true),
});
export type BulkAttendanceRequest = z.input<typeof BulkAttendanceRequestSchema>;

export type SessionAttendanceWindowStatus =
  | "OPEN"
  | "NOT_STARTED"
  | "CLOSED"
  | "WRONG_DAY";

export interface SessionAttendanceWindow {
  status: SessionAttendanceWindowStatus;
  can_submit: boolean;
  day_of_week: string;
  current_day_of_week: string;
  start_time: string;
  end_time: string;
  current_time_wib: string;
  current_date_wib: string;
  reason: string;
}

export interface SessionAttendanceRecord {
  id: string;
  schedule_id: string;
  student_id: string;
  class_id: string;
  date: string;
  status: AttendanceStatus;
  notes: string | null;
  recorded_by: string | null;
  subject: string;
  start_time: string;
  end_time: string;
  teacher_name: string;
}

export interface AbsentStudentGuardian {
  id: string;
  name: string;
  phone: string | null;
}

export interface AbsentStudentContact {
  student_id: string;
  student_name: string;
  status: AttendanceStatus;
  notes: string | null;
  guardians: AbsentStudentGuardian[];
}

export interface BulkAttendanceResponse {
  success: boolean;
  recorded_count: number;
  notified_count: number;
  absent_contacts: AbsentStudentContact[];
}

// Validation Helpers
export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isAllowedHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// Leave Requests
export const CreateLeaveRequestSchema = z.object({
  student_id: z.string(),
  leave_type: LeaveTypeSchema,
  start_date: z
    .string()
    .refine(isValidCalendarDate, "Tanggal mulai harus format YYYY-MM-DD yang valid"),
  end_date: z
    .string()
    .refine(isValidCalendarDate, "Tanggal selesai harus format YYYY-MM-DD yang valid"),
  reason: z.string().min(3, "Alasan izin minimal 3 karakter"),
  attachment_url: z
    .string()
    .nullable()
    .optional()
    .refine(
      (val) => !val || !val.trim() || isAllowedHttpUrl(val),
      "URL lampiran hanya mendukung protokol http:// atau https://"
    ),
});
export type CreateLeaveRequest = z.infer<typeof CreateLeaveRequestSchema>;

export const ReviewLeaveRequestSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  review_notes: z.string().optional(),
});
export type ReviewLeaveRequest = z.infer<typeof ReviewLeaveRequestSchema>;

// Academic
export const CreateAssignmentRequestSchema = z.object({
  class_id: z.string(),
  title: z.string().min(3, "Judul tugas minimal 3 karakter"),
  description: z.string(),
  subject: z.string(),
  due_date: z.string(),
});
export type CreateAssignmentRequest = z.infer<typeof CreateAssignmentRequestSchema>;

export const CreateGradeNoteRequestSchema = z.object({
  student_id: z.string(),
  subject: z.string(),
  assessment_type: AssessmentTypeSchema.default("UH"),
  assessment_title: z.string().optional(),
  semester: z.number().int(),
  academic_year: z.string(),
  score: z.number().min(0).max(100),
  notes: z.string().optional(),
});
export type CreateGradeNoteRequest = z.infer<typeof CreateGradeNoteRequestSchema>;

// Announcements
export const CreateAnnouncementRequestSchema = z.object({
  title: z.string().min(3, "Judul minimal 3 karakter"),
  content: z.string().min(5, "Isi pengumuman minimal 5 karakter"),
  category: AnnouncementCategorySchema,
  target_role: z.enum(["ALL", "GUARDIAN", "TEACHER"]).default("ALL"),
  class_id: z.string().nullable().optional(),
  is_pinned: z.boolean().default(false),
});
export type CreateAnnouncementRequest = z.infer<typeof CreateAnnouncementRequestSchema>;

export interface AnnouncementReadReceipt {
  user_id: string;
  user_name: string;
  role: Role;
  read_at: string;
}

export interface AnnouncementReadsResponse {
  announcement_id: string;
  read_count: number;
  target_count: number;
  readers: AnnouncementReadReceipt[];
}

// Threads & Messages
export const CreateThreadRequestSchema = z.object({
  student_id: z.string(),
  teacher_id: z.string(),
  subject: z.string().min(3, "Subjek pesan minimal 3 karakter"),
  initial_message: z.string().min(1, "Pesan tidak boleh kosong"),
});
export type CreateThreadRequest = z.infer<typeof CreateThreadRequestSchema>;

export const SendMessageRequestSchema = z.object({
  content: z.string().min(1, "Isi pesan tidak boleh kosong"),
});
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;

// Invoices
export const CreateInvoiceRequestSchema = z.object({
  student_id: z.string(),
  title: z.string().min(3, "Judul tagihan minimal 3 karakter"),
  description: z.string().optional(),
  amount: z.number().positive("Nominal harus lebih besar dari 0"),
  due_date: z.string(),
});
export type CreateInvoiceRequest = z.infer<typeof CreateInvoiceRequestSchema>;

export const SubmitPaymentRequestSchema = z
  .object({
    payment_method: z.string().optional(),
    payment_ref: z.string().optional(),
    proof_note: z.string().optional(),
    payment_proof_url: z
      .string()
      .nullable()
      .optional()
      .refine(
        (val) => !val || !val.trim() || isAllowedHttpUrl(val),
        "URL bukti pembayaran hanya mendukung protokol http:// atau https://"
      ),
  })
  .refine(
    (data) =>
      Boolean(
        data.payment_proof_url?.trim() ||
          data.payment_ref?.trim() ||
          data.proof_note?.trim()
      ),
    {
      message: "Bukti atau referensi pembayaran wajib diisi",
    }
  );
export type SubmitPaymentRequest = z.infer<typeof SubmitPaymentRequestSchema>;

export const VerifyInvoiceRequestSchema = z.object({
  status: z.enum(["PAID", "REJECTED"]),
  notes: z.string().optional(),
});
export type VerifyInvoiceRequest = z.infer<typeof VerifyInvoiceRequestSchema>;

// Student Excel Import
export const ImportStudentsRequestSchema = z.object({
  file_base64: z.string().min(1, "File Excel wajib diunggah"),
  dry_run: z.boolean().optional().default(false),
});
export type ImportStudentsRequest = z.input<typeof ImportStudentsRequestSchema>;

export interface StudentImportRowError {
  row: number;
  nis?: string;
  full_name?: string;
  field?: string;
  message: string;
}

export interface StudentImportPreviewRow {
  row: number;
  nis: string;
  nisn: string;
  full_name: string;
  class_name: string;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string | null;
  guardian_action: "EXISTING" | "CREATE";
}

export interface StudentImportCredential {
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string | null;
  temporary_password: string;
  student_names: string[];
}

export interface ImportStudentsResponse {
  dry_run: boolean;
  total_rows: number;
  valid_count: number;
  imported_count: number;
  error_count: number;
  preview: StudentImportPreviewRow[];
  errors: StudentImportRowError[];
  created_guardians: StudentImportCredential[];
}

// ==========================================
// 4. Utility Formatters (Indonesian Context)
// ==========================================

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rounded);
  return formatted.replace(/\s+/g, " ");
}

export function formatTanggalId(
  dateStr: string,
  opts?: { includeDay?: boolean; shortMonth?: boolean }
): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const hariArr = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const bulanLengkap = [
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
  const bulanPendek = [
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

  const d = date.getDate();
  const m = opts?.shortMonth ? bulanPendek[date.getMonth()] : bulanLengkap[date.getMonth()];
  const y = date.getFullYear();

  if (opts?.includeDay) {
    const hari = hariArr[date.getDay()];
    return `${hari}, ${d} ${m} ${y}`;
  }
  return `${d} ${m} ${y}`;
}

export interface SubjectReportRow {
  subject: string;
  uhScores: number[];
  uhAvg: number | null;
  utsScore: number | null;
  uasScore: number | null;
  finalScore: number;
  predicate: "A" | "B" | "C" | "D";
  predicateLabel: string;
  latestNotes: string | null;
  teacherName: string | null;
  semester: number;
  academicYear: string;
}

export function getGradePredicate(score: number): {
  predicate: "A" | "B" | "C" | "D";
  label: string;
} {
  if (score >= 90) return { predicate: "A", label: "Sangat Baik" };
  if (score >= 80) return { predicate: "B", label: "Baik" };
  if (score >= 70) return { predicate: "C", label: "Cukup" };
  return { predicate: "D", label: "Perlu Bimbingan" };
}

/**
 * Mengelompokkan nilai ujian per mata pelajaran dan menghitung Nilai Akhir
 * dengan bobot standar 40% Ujian Harian (UH) + 30% UTS + 30% UAS,
 * dinormalisasi terhadap komponen ujian yang sudah tersedia.
 */
export function buildSubjectReportSummary(grades: GradeNote[]): SubjectReportRow[] {
  const bySubject = new Map<string, GradeNote[]>();
  for (const g of grades) {
    const key = g.subject.trim();
    const list = bySubject.get(key) || [];
    list.push(g);
    bySubject.set(key, list);
  }

  const rows: SubjectReportRow[] = [];
  for (const [subject, items] of bySubject.entries()) {
    const uhItems = items.filter((i) => (i.assessment_type || "UH") === "UH");
    const utsItem = items.find((i) => i.assessment_type === "UTS") || null;
    const uasItem = items.find((i) => i.assessment_type === "UAS") || null;

    const uhScores = uhItems.map((i) => i.score);
    const uhAvg =
      uhScores.length > 0
        ? Math.round(
            (uhScores.reduce((acc, s) => acc + s, 0) / uhScores.length) * 10
          ) / 10
        : null;
    const utsScore = utsItem ? utsItem.score : null;
    const uasScore = uasItem ? uasItem.score : null;

    let weightedSum = 0;
    let totalWeight = 0;
    if (uhAvg !== null) {
      weightedSum += uhAvg * 0.4;
      totalWeight += 0.4;
    }
    if (utsScore !== null) {
      weightedSum += utsScore * 0.3;
      totalWeight += 0.3;
    }
    if (uasScore !== null) {
      weightedSum += uasScore * 0.3;
      totalWeight += 0.3;
    }

    const finalScore =
      totalWeight > 0 ? Math.round(weightedSum / totalWeight) : Math.round(items[0].score);
    const { predicate, label } = getGradePredicate(finalScore);

    const latestNoteItem =
      uasItem?.notes?.trim()
        ? uasItem
        : utsItem?.notes?.trim()
        ? utsItem
        : items.find((i) => Boolean(i.notes?.trim())) || items[0];

    rows.push({
      subject,
      uhScores,
      uhAvg,
      utsScore,
      uasScore,
      finalScore,
      predicate,
      predicateLabel: label,
      latestNotes: latestNoteItem?.notes?.trim() || null,
      teacherName: items[0]?.teacher_name || null,
      semester: items[0]?.semester || 1,
      academicYear: items[0]?.academic_year || "2026/2027",
    });
  }

  return rows.sort((a, b) => a.subject.localeCompare(b.subject, "id"));
}
