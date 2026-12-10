import { Platform } from "react-native";
import { INTERNAL_ATTACHMENT_PATH_REGEX } from "@neoschola/shared";
import type {
  LoginRequest,
  LoginResponse,
  MeResponse,
  SchoolConfig,
  UpdateSchoolConfigRequest,
  ChangePasswordRequest,
  AdminResetPasswordRequest,
  Class,
  Student,
  StudentDashboardResponse,
  Attendance,
  AttendanceStatus,
  SessionAttendanceRecord,
  SessionAttendanceWindow,
  BulkAttendanceRequest,
  BulkAttendanceResponse,
  LeaveRequest,
  LeaveType,
  CreateLeaveRequest,
  ReviewLeaveRequest,
  Schedule,
  Assignment,
  CreateAssignmentRequest,
  GradeNote,
  CreateGradeNoteRequest,
  Announcement,
  AnnouncementReadsResponse,
  CreateAnnouncementRequest,
  MessageThread,
  CreateThreadRequest,
  Message,
  SendMessageRequest,
  Invoice,
  CreateInvoiceRequest,
  BulkInvoiceRequest,
  BulkInvoiceResponse,
  SubmitPaymentRequest,
  VerifyInvoiceRequest,
  AttachmentKind,
  AttachmentMetadata,
  CreateClassRequest,
  UpdateClassRequest,
  CreateTeacherRequest,
  UpdateTeacherRequest,
  MasterTeacherSummary,
  CreateScheduleRequest,
  UpdateScheduleRequest,
  CredentialExportRequest,
  Notification,
  StaffAttendanceSummaryResponse,
  ImportStudentsRequest,
  ImportStudentsResponse,
} from "@neoschola/shared";

// Base API URL dari environment Expo atau fallback localhost
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3001";

let currentToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

const NON_SESSION_401_ENDPOINTS = new Set([
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/change-password",
]);

export function setAuthToken(token: string | null) {
  currentToken = token;
}

export function getAuthToken(): string | null {
  return currentToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  data?: unknown;

  constructor(message: string, code = "UNKNOWN_ERROR", status = 500, data?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

type QueryParams = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  params?: QueryParams;
  token?: string | null;
}

function buildUrl(endpoint: string, params?: QueryParams): string {
  let url = `${BASE_URL}${endpoint}`;
  if (!params) return url;

  const query = Object.entries(params)
    .filter(([_, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");

  if (query) {
    url += (url.includes("?") ? "&" : "?") + query;
  }
  return url;
}

async function parseResponseJson(response: Response): Promise<any> {
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  return null;
}

function throwApiClientError(
  response: Response,
  responseData: any,
  endpoint?: string
): never {
  if (
    response.status === 401 &&
    (!endpoint || !NON_SESSION_401_ENDPOINTS.has(endpoint)) &&
    unauthorizedHandler
  ) {
    unauthorizedHandler();
  }
  const errorCode = responseData?.error?.code || `HTTP_${response.status}`;
  const errorMessage =
    responseData?.error?.message || getFallbackErrorMessage(response.status);
  throw new ApiClientError(errorMessage, errorCode, response.status, responseData);
}

function extractFilenameFromDisposition(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return utf8Match[1].trim().replace(/^"|"$/g, "");
    }
  }
  const basicMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i.exec(headerValue);
  const raw = basicMatch?.[1] || basicMatch?.[2];
  return raw ? raw.trim() : null;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, params, token = currentToken } = options;
  const url = buildUrl(endpoint, params);

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const effectiveToken = token || currentToken;
  if (!effectiveToken && endpoint !== "/api/auth/login") {
    throw new ApiClientError(
      "Sesi Anda telah berakhir. Silakan masuk kembali.",
      "UNAUTHORIZED",
      401
    );
  }
  if (effectiveToken) {
    headers["Authorization"] = `Bearer ${effectiveToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      "Gagal terhubung ke server sekolah. Periksa koneksi internet Anda.",
      "NETWORK_ERROR",
      0
    );
  }

  const responseData = await parseResponseJson(response);

  if (!response.ok) {
    throwApiClientError(response, responseData, endpoint);
  }

  return responseData as T;
}

async function requestBinary(
  endpoint: string,
  params?: QueryParams,
  options?: { method?: "GET" | "POST"; body?: unknown }
): Promise<{ bytes: Uint8Array; filename: string | null }> {
  const url = buildUrl(endpoint, params);
  const headers: Record<string, string> = {};
  if (!currentToken) {
    throw new ApiClientError(
      "Sesi Anda telah berakhir. Silakan masuk kembali.",
      "UNAUTHORIZED",
      401
    );
  }
  headers["Authorization"] = `Bearer ${currentToken}`;
  if (options?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options?.method ?? "GET",
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      "Gagal terhubung ke server sekolah. Periksa koneksi internet Anda.",
      "NETWORK_ERROR",
      0
    );
  }

  if (!response.ok) {
    const responseData = await parseResponseJson(response);
    throwApiClientError(response, responseData, endpoint);
  }

  const arrayBuffer = await response.arrayBuffer();
  const filename = extractFilenameFromDisposition(
    response.headers.get("content-disposition")
  );
  return {
    bytes: new Uint8Array(arrayBuffer),
    filename,
  };
}

async function requestFormData<T>(
  endpoint: string,
  formData: FormData
): Promise<T> {
  const url = buildUrl(endpoint);
  if (!currentToken) {
    throw new ApiClientError(
      "Sesi Anda telah berakhir. Silakan masuk kembali.",
      "UNAUTHORIZED",
      401
    );
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${currentToken}`,
      },
      body: formData,
    });
  } catch {
    throw new ApiClientError(
      "Gagal mengunggah berkas ke server. Periksa koneksi internet Anda.",
      "NETWORK_ERROR",
      0
    );
  }

  const responseData = await parseResponseJson(response);
  if (!response.ok) {
    throwApiClientError(response, responseData, endpoint);
  }
  return responseData as T;
}

function getFallbackErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return "Data yang dikirim tidak valid. Mohon periksa kembali formulir Anda.";
    case 401:
      return "Sesi Anda telah berakhir. Silakan masuk kembali.";
    case 403:
      return "Anda tidak memiliki hak akses untuk melakukan tindakan ini.";
    case 404:
      return "Data yang diminta tidak ditemukan di sistem sekolah.";
    case 500:
    case 502:
    case 503:
      return "Server sekolah sedang mengalami kendala. Silakan coba beberapa saat lagi.";
    default:
      return "Terjadi kesalahan pada sistem. Silakan coba lagi.";
  }
}

// Autentikasi
export async function login(credentials: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: credentials,
  });
}

export async function logout(
  tokenOverride?: string | null
): Promise<{ ok: boolean; message: string }> {
  return request<{ ok: boolean; message: string }>("/api/auth/logout", {
    method: "POST",
    token: tokenOverride ?? currentToken,
  });
}

export interface ClassAttendanceItem {
  student_id: string;
  nis: string;
  student_name: string;
  attendance_id: string | null;
  schedule_id?: string | null;
  status: AttendanceStatus | null;
  check_in_time: string | null;
  check_out_time: string | null;
  notes: string | null;
  approved_leave_id?: string | null;
  approved_leave_type?: LeaveType | null;
  approved_leave_reason?: string | null;
}

export interface ExtendedMeResponse extends MeResponse {
  students?: Student[];
  classes?: Class[];
  school?: SchoolConfig;
}

export async function getMe(): Promise<ExtendedMeResponse> {
  return request<ExtendedMeResponse>("/api/auth/me");
}

export async function changePassword(
  payload: ChangePasswordRequest
): Promise<{ ok: boolean; message: string }> {
  return request<{ ok: boolean; message: string }>("/api/auth/change-password", {
    method: "POST",
    body: payload,
  });
}

export async function adminResetPassword(
  payload: AdminResetPasswordRequest
): Promise<{ ok: boolean; message: string }> {
  return request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
    method: "POST",
    body: payload,
  });
}

export async function getSchoolConfig(): Promise<{ school: SchoolConfig }> {
  return request<{ school: SchoolConfig }>("/api/school");
}

export async function updateSchoolConfig(
  payload: UpdateSchoolConfigRequest
): Promise<{ school: SchoolConfig }> {
  return request<{ school: SchoolConfig }>("/api/school", {
    method: "PATCH",
    body: payload,
  });
}

// Peserta Didik & Dashboard
export async function getStudents(): Promise<{ students: Student[] }> {
  return request<{ students: Student[] }>("/api/students");
}

export async function getStudentDashboard(
  studentId: string
): Promise<StudentDashboardResponse> {
  return request<StudentDashboardResponse>(`/api/students/${studentId}/dashboard`);
}

// Presensi
export async function getAttendance(params?: {
  student_id?: string;
  month?: string;
  from?: string;
  to?: string;
}): Promise<{ items: Attendance[]; session_items?: SessionAttendanceRecord[] }> {
  return request<{ items: Attendance[]; session_items?: SessionAttendanceRecord[] }>(
    "/api/attendance",
    { params }
  );
}

export async function getClassAttendance(params: {
  class_id: string;
  date?: string;
  schedule_id?: string;
}): Promise<{
  class_id: string;
  date: string;
  schedule?: Schedule | null;
  session_window?: SessionAttendanceWindow;
  items: ClassAttendanceItem[];
}> {
  return request<{
    class_id: string;
    date: string;
    schedule?: Schedule | null;
    session_window?: SessionAttendanceWindow;
    items: ClassAttendanceItem[];
  }>("/api/attendance/class", { params });
}

export async function bulkAttendance(
  payload: BulkAttendanceRequest
): Promise<BulkAttendanceResponse> {
  return request<BulkAttendanceResponse>(
    "/api/attendance/bulk",
    {
      method: "POST",
      body: payload,
    }
  );
}

// Pengajuan Izin
export async function getLeaveRequests(params?: {
  student_id?: string;
}): Promise<{ items: LeaveRequest[] }> {
  return request<{ items: LeaveRequest[] }>("/api/leave-requests", { params });
}

export async function createLeaveRequest(
  payload: CreateLeaveRequest
): Promise<{ leave_request: LeaveRequest }> {
  return request<{ leave_request: LeaveRequest }>("/api/leave-requests", {
    method: "POST",
    body: payload,
  });
}

export async function reviewLeaveRequest(
  id: string,
  payload: ReviewLeaveRequest
): Promise<{ leave_request: LeaveRequest }> {
  return request<{ leave_request: LeaveRequest }>(
    `/api/leave-requests/${id}/review`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

// Akademik
export async function getSchedule(params?: {
  class_id?: string;
  student_id?: string;
  mine?: boolean;
}): Promise<{ schedules: Schedule[] }> {
  const queryParams = params
    ? {
        class_id: params.class_id,
        student_id: params.student_id,
        mine: params.mine ? "1" : undefined,
      }
    : undefined;
  return request<{ schedules: Schedule[] }>("/api/academic/schedule", {
    params: queryParams,
  });
}

export async function getAssignments(params?: {
  class_id?: string;
  student_id?: string;
}): Promise<{ assignments: Assignment[] }> {
  return request<{ assignments: Assignment[] }>("/api/academic/assignments", {
    params,
  });
}

export async function createAssignment(
  payload: CreateAssignmentRequest
): Promise<{ assignment: Assignment }> {
  return request<{ assignment: Assignment }>("/api/academic/assignments", {
    method: "POST",
    body: payload,
  });
}

export async function deleteAssignment(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return request<{ deleted: boolean; id: string }>(
    `/api/academic/assignments/${id}`,
    {
      method: "DELETE",
    }
  );
}

export async function getGrades(params: {
  student_id: string;
  assessment_type?: "UH" | "UTS" | "UAS";
}): Promise<{ grades: GradeNote[] }> {
  return request<{ grades: GradeNote[] }>("/api/academic/grades", { params });
}

export async function createGrade(
  payload: CreateGradeNoteRequest
): Promise<{ grade_note: GradeNote }> {
  return request<{ grade_note: GradeNote }>("/api/academic/grades", {
    method: "POST",
    body: payload,
  });
}

// Pengumuman
export async function getAnnouncements(params?: {
  class_id?: string;
  category?: string;
}): Promise<{ announcements: Announcement[] }> {
  return request<{ announcements: Announcement[] }>("/api/announcements", {
    params,
  });
}

export async function createAnnouncement(
  payload: CreateAnnouncementRequest
): Promise<{ announcement: Announcement }> {
  return request<{ announcement: Announcement }>("/api/announcements", {
    method: "POST",
    body: payload,
  });
}

export async function ackAnnouncement(
  id: string
): Promise<{ success: boolean; read_at: string }> {
  return request<{ success: boolean; read_at: string }>(
    `/api/announcements/${id}/ack`,
    {
      method: "POST",
    }
  );
}

export async function getAnnouncementReads(
  id: string
): Promise<AnnouncementReadsResponse> {
  return request<AnnouncementReadsResponse>(`/api/announcements/${id}/reads`);
}

// Pesan Langsung (Threads & Messages)
export async function getThreads(): Promise<{
  threads: MessageThread[];
  service_hours?: string;
}> {
  return request<{ threads: MessageThread[]; service_hours?: string }>("/api/threads");
}

export async function createThread(
  payload: CreateThreadRequest
): Promise<{ thread: MessageThread }> {
  return request<{ thread: MessageThread }>("/api/threads", {
    method: "POST",
    body: payload,
  });
}

export async function getThreadMessages(
  id: string
): Promise<{ thread?: MessageThread; messages: Message[]; service_hours?: string }> {
  return request<{ thread?: MessageThread; messages: Message[]; service_hours?: string }>(
    `/api/threads/${id}/messages`
  );
}

export async function sendThreadMessage(
  id: string,
  payload: SendMessageRequest
): Promise<{ message: Message }> {
  return request<{ message: Message }>(`/api/threads/${id}/messages`, {
    method: "POST",
    body: payload,
  });
}

export async function markThreadRead(id: string): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/threads/${id}/read`, {
    method: "POST",
  });
}

// Tagihan & Keuangan
export async function getInvoices(params?: {
  student_id?: string;
  status?: string;
}): Promise<{ invoices: Invoice[] }> {
  return request<{ invoices: Invoice[] }>("/api/invoices", { params });
}

export async function createInvoice(
  payload: CreateInvoiceRequest
): Promise<{ invoice: Invoice }> {
  return request<{ invoice: Invoice }>("/api/invoices", {
    method: "POST",
    body: payload,
  });
}

export async function submitPayment(
  id: string,
  payload: SubmitPaymentRequest
): Promise<{ invoice: Invoice }> {
  return request<{ invoice: Invoice }>(`/api/invoices/${id}/submit-payment`, {
    method: "POST",
    body: payload,
  });
}

export async function verifyInvoice(
  id: string,
  payload: VerifyInvoiceRequest
): Promise<{ invoice: Invoice }> {
  return request<{ invoice: Invoice }>(`/api/invoices/${id}/verify`, {
    method: "PATCH",
    body: payload,
  });
}

export async function getAttendanceSummary(): Promise<StaffAttendanceSummaryResponse> {
  return request<StaffAttendanceSummaryResponse>("/api/attendance/summary");
}

// Notifikasi
export async function getNotifications(): Promise<{
  notifications: Notification[];
  unread_count: number;
}> {
  return request<{ notifications: Notification[]; unread_count: number }>(
    "/api/notifications"
  );
}

export async function markNotificationRead(id: string): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/notifications/${id}/read`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsRead(): Promise<{
  success: boolean;
  updated_count: number;
}> {
  return request<{ success: boolean; updated_count: number }>(
    "/api/notifications/read-all",
    {
      method: "POST",
    }
  );
}

// Impor & Ekspor Excel (.xlsx)
export async function downloadStudentImportTemplate(): Promise<{
  bytes: Uint8Array;
  filename: string;
}> {
  const res = await requestBinary("/api/students/import/template");
  return {
    bytes: res.bytes,
    filename: res.filename || "template-impor-siswa-neoschola.xlsx",
  };
}

export async function importStudentsXlsx(
  payload: ImportStudentsRequest
): Promise<ImportStudentsResponse> {
  return request<ImportStudentsResponse>("/api/students/import", {
    method: "POST",
    body: payload,
  });
}

const IMPORT_ENDPOINTS: Record<
  import("@neoschola/shared").ImportEntityType,
  { template: string; importUrl: string; defaultFilename: string }
> = {
  students: {
    template: "/api/students/import/template",
    importUrl: "/api/students/import",
    defaultFilename: "template-impor-siswa-neoschola.xlsx",
  },
  teachers: {
    template: "/api/teachers/import/template",
    importUrl: "/api/teachers/import",
    defaultFilename: "template-impor-guru-neoschola.xlsx",
  },
  guardians: {
    template: "/api/guardians/import/template",
    importUrl: "/api/guardians/import",
    defaultFilename: "template-impor-orangtua-neoschola.xlsx",
  },
  schedules: {
    template: "/api/academic/schedule/import/template",
    importUrl: "/api/academic/schedule/import",
    defaultFilename: "template-impor-jadwal-neoschola.xlsx",
  },
};

export async function downloadImportTemplate(
  entity: import("@neoschola/shared").ImportEntityType
): Promise<{ bytes: Uint8Array; filename: string }> {
  const cfg = IMPORT_ENDPOINTS[entity];
  const res = await requestBinary(cfg.template);
  return {
    bytes: res.bytes,
    filename: res.filename || cfg.defaultFilename,
  };
}

export async function importDataXlsx(
  entity: import("@neoschola/shared").ImportEntityType,
  payload: ImportStudentsRequest
): Promise<
  ImportStudentsResponse | import("@neoschola/shared").GenericImportResponse
> {
  return request(IMPORT_ENDPOINTS[entity].importUrl, {
    method: "POST",
    body: payload,
  });
}

export async function downloadAttendanceExportXlsx(params?: {
  month?: string;
  class_id?: string;
}): Promise<{ bytes: Uint8Array; filename: string }> {
  const res = await requestBinary("/api/attendance/export", params);
  return {
    bytes: res.bytes,
    filename:
      res.filename || `rekap-presensi-${params?.month || "bulanan"}.xlsx`,
  };
}

export async function downloadInvoicesExportXlsx(params?: {
  month?: string;
  status?: string;
}): Promise<{ bytes: Uint8Array; filename: string }> {
  const res = await requestBinary("/api/invoices/export", params);
  return {
    bytes: res.bytes,
    filename: res.filename || `buku-kas-spp-${params?.month || "semua"}.xlsx`,
  };
}

export async function downloadSchoolExport(): Promise<{ bytes: Uint8Array; filename: string }> {
  if (Platform.OS !== "web" || typeof document === "undefined") throw new Error("Unduhan tersedia melalui browser Web.");
  const res = await requestBinary("/api/school/export");
  return { bytes: res.bytes, filename: res.filename || "neoschola-data.zip" };
}

// P1: Unggah & Pratinjau Lampiran Terautentikasi
export async function uploadAttachment(params: {
  file: Blob | File;
  filename: string;
  kind: AttachmentKind;
  student_id: string;
}): Promise<{ attachment: AttachmentMetadata }> {
  const formData = new FormData();
  formData.append("kind", params.kind);
  formData.append("student_id", params.student_id);
  formData.append("file", params.file, params.filename);
  return requestFormData<{ attachment: AttachmentMetadata }>(
    "/api/attachments",
    formData
  );
}

export async function fetchAuthenticatedAttachment(
  attachmentPath: string
): Promise<{ blob: Blob; mimeType: string; filename: string }> {
  if (!INTERNAL_ATTACHMENT_PATH_REGEX.test(attachmentPath)) {
    throw new ApiClientError(
      "Path lampiran internal tidak valid.",
      "INVALID_ATTACHMENT_PATH",
      400
    );
  }
  if (!currentToken) {
    throw new ApiClientError(
      "Sesi Anda telah berakhir. Silakan masuk kembali.",
      "UNAUTHORIZED",
      401
    );
  }
  const url = buildUrl(attachmentPath);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${currentToken}` },
    });
  } catch {
    throw new ApiClientError(
      "Gagal memuat lampiran dari server sekolah.",
      "NETWORK_ERROR",
      0
    );
  }

  if (!response.ok) {
    const responseData = await parseResponseJson(response);
    throwApiClientError(response, responseData, attachmentPath);
  }

  const blob = await response.blob();
  const mimeType =
    response.headers.get("content-type") || blob.type || "application/octet-stream";
  const filename =
    extractFilenameFromDisposition(response.headers.get("content-disposition")) ||
    "lampiran";

  return { blob, mimeType, filename };
}

// P2: Terbit Tagihan SPP Massal
export async function createBulkInvoices(
  payload: BulkInvoiceRequest
): Promise<BulkInvoiceResponse> {
  return request<BulkInvoiceResponse>("/api/invoices/bulk", {
    method: "POST",
    body: payload,
  });
}

// P3: Master Data Kelas, Guru, Jadwal & Unduh Kredensial Excel
export async function getClasses(options?: {
  include_archived?: boolean;
}): Promise<{ classes: Class[] }> {
  return request<{ classes: Class[] }>("/api/classes", {
    params: options?.include_archived ? { include_archived: "1" } : undefined,
  });
}

export async function createClass(
  payload: CreateClassRequest
): Promise<{ class: Class }> {
  return request<{ class: Class }>("/api/classes", {
    method: "POST",
    body: payload,
  });
}

export async function updateClass(
  id: string,
  payload: UpdateClassRequest
): Promise<{ class: Class }> {
  return request<{ class: Class }>(`/api/classes/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function archiveClass(
  id: string
): Promise<{ ok: boolean; class: Class }> {
  return request<{ ok: boolean; class: Class }>(`/api/classes/${id}`, {
    method: "DELETE",
  });
}

export async function getTeachers(): Promise<{
  teachers: MasterTeacherSummary[];
}> {
  return request<{ teachers: MasterTeacherSummary[] }>("/api/teachers");
}

export async function createTeacher(
  payload: CreateTeacherRequest
): Promise<{ teacher: MasterTeacherSummary; temporary_password: string }> {
  return request<{ teacher: MasterTeacherSummary; temporary_password: string }>(
    "/api/teachers",
    {
      method: "POST",
      body: payload,
    }
  );
}

export async function updateTeacher(
  id: string,
  payload: UpdateTeacherRequest
): Promise<{ teacher: MasterTeacherSummary }> {
  return request<{ teacher: MasterTeacherSummary }>(`/api/teachers/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function resetTeacherPassword(
  id: string
): Promise<{ teacher: MasterTeacherSummary; temporary_password: string }> {
  return request<{ teacher: MasterTeacherSummary; temporary_password: string }>(
    `/api/teachers/${id}/reset-password`,
    {
      method: "POST",
    }
  );
}

export async function createSchedule(
  payload: CreateScheduleRequest
): Promise<{ schedule: Schedule }> {
  return request<{ schedule: Schedule }>("/api/academic/schedules", {
    method: "POST",
    body: payload,
  });
}

export async function updateSchedule(
  id: string,
  payload: UpdateScheduleRequest
): Promise<{ schedule: Schedule }> {
  return request<{ schedule: Schedule }>(`/api/academic/schedules/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function deleteSchedule(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/academic/schedules/${id}`, {
    method: "DELETE",
  });
}

export async function downloadCredentialsExportXlsx(
  payload: CredentialExportRequest
): Promise<{ bytes: Uint8Array; filename: string }> {
  const res = await requestBinary("/api/credentials/export", undefined, {
    method: "POST",
    body: payload,
  });
  return {
    bytes: res.bytes,
    filename: res.filename || "kredensial-neoschola.xlsx",
  };
}

export function getPushKey() {
  return request<{ publicKey: string | null }>("/api/push/key");
}

export function savePushSubscription(subscription: PushSubscriptionJSON) {
  return request<{ success: boolean }>("/api/push/subscriptions", { method: "POST", body: subscription });
}

export function deletePushSubscription(endpoint: string) {
  return request<{ success: boolean }>("/api/push/subscriptions", { method: "DELETE", body: { endpoint } });
}
