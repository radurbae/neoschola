import type { Database } from "bun:sqlite";
import { DEFAULT_SCHOOL_CONFIG, type SchoolConfig } from "@neoschola/shared";

export const DDL_SCHEMA = `
-- 0. Schema Migrations Registry
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 0b. School Settings (Single-row Pilot/Production Profile)
CREATE TABLE IF NOT EXISTS school_settings (
  id TEXT PRIMARY KEY CHECK(id = 'default'),
  school_name TEXT NOT NULL,
  school_subtitle TEXT,
  bank_name TEXT NOT NULL,
  bank_account_no TEXT NOT NULL,
  bank_account_holder TEXT NOT NULL,
  receipt_footer_note TEXT NOT NULL,
  is_demo_mode INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('GUARDIAN', 'TEACHER', 'ADMIN')),
  phone TEXT,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);

-- 2. Classes
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  grade_level INTEGER NOT NULL,
  academic_year TEXT NOT NULL,
  homeroom_teacher_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Students
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  nis TEXT NOT NULL UNIQUE,
  nisn TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  nickname TEXT NOT NULL,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
  gender TEXT NOT NULL CHECK(gender IN ('L', 'P')),
  birth_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Guardian Students
CREATE TABLE IF NOT EXISTS guardian_students (
  id TEXT PRIMARY KEY,
  guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(guardian_id, student_id)
);

-- 5. Attendances
CREATE TABLE IF NOT EXISTS attendances (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('HADIR', 'SAKIT', 'IZIN', 'ALPA')),
  check_in_time TEXT,
  check_out_time TEXT,
  notes TEXT,
  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(student_id, date)
);

-- 6. Leave Requests
CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL CHECK(leave_type IN ('SAKIT', 'IZIN')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  attachment_url TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  review_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 7. Schedules
CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL CHECK(day_of_week IN ('SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  subject TEXT NOT NULL,
  teacher_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  teacher_name TEXT NOT NULL,
  room TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 7b. Session Attendances (Presensi per Jam Pelajaran)
CREATE TABLE IF NOT EXISTS session_attendances (
  id TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('HADIR', 'SAKIT', 'IZIN', 'ALPA')),
  notes TEXT,
  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(schedule_id, student_id, date)
);

-- 8. Assignments
CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  subject TEXT NOT NULL,
  due_date TEXT NOT NULL,
  assigned_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Grade Notes (Nilai Ujian: UH, UTS, UAS)
CREATE TABLE IF NOT EXISTS grade_notes (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  assessment_type TEXT NOT NULL DEFAULT 'UH' CHECK(assessment_type IN ('UH', 'UTS', 'UAS')),
  assessment_title TEXT,
  semester INTEGER NOT NULL,
  academic_year TEXT NOT NULL,
  score REAL NOT NULL,
  notes TEXT,
  teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('DARURAT', 'SEKOLAH', 'KELAS', 'KEGIATAN')),
  target_role TEXT NOT NULL DEFAULT 'ALL' CHECK(target_role IN ('ALL', 'GUARDIAN', 'TEACHER')),
  class_id TEXT REFERENCES classes(id) ON DELETE CASCADE,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. Announcement Reads
CREATE TABLE IF NOT EXISTS announcement_reads (
  id TEXT PRIMARY KEY,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(announcement_id, user_id)
);

-- 12. Message Threads
CREATE TABLE IF NOT EXISTS message_threads (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. Messages
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES message_threads(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 14. Invoices
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  amount REAL NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(status IN ('UNPAID', 'WAITING_VERIFICATION', 'PAID', 'OVERDUE', 'REJECTED')),
  payment_method TEXT,
  payment_ref TEXT,
  proof_note TEXT,
  payment_proof_url TEXT,
  receipt_no TEXT,
  paid_at TEXT,
  verified_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 15. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('PRESENSI', 'IZIN', 'PENGUMUMAN', 'PESAN', 'TAGIHAN', 'AKADEMIK')),
  reference_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Attachments (P1 - Authenticated Upload Storage Metadata)
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('LEAVE', 'PAYMENT')),
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for performance & quick lookup
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S+07:00', 'now', '+7 hours'))
);
CREATE TRIGGER IF NOT EXISTS audit_logs_no_update BEFORE UPDATE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete BEFORE DELETE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_guardian_students_g ON guardian_students(guardian_id);
CREATE INDEX IF NOT EXISTS idx_guardian_students_s ON guardian_students(student_id);
CREATE INDEX IF NOT EXISTS idx_attendances_student_date ON attendances(student_id, date);
CREATE INDEX IF NOT EXISTS idx_attendances_class_date ON attendances(class_id, date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_student ON leave_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_schedules_class_day ON schedules(class_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_session_att_sched_date ON session_attendances(schedule_id, date);
CREATE INDEX IF NOT EXISTS idx_session_att_student_date ON session_attendances(student_id, date);
CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_grade_notes_student ON grade_notes(student_id);
CREATE INDEX IF NOT EXISTS idx_announcements_cat_class ON announcements(category, class_id);
CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_invoices_student ON invoices(student_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_receipt_no_unique ON invoices(receipt_no) WHERE receipt_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_attachments_student ON attachments(student_id, kind);

-- Better Auth core tables (synced with users.id for real DB sessions & revocation)
CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL DEFAULT 1,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_better_auth_session_user ON "session"("userId");
CREATE INDEX IF NOT EXISTS idx_better_auth_account_user ON "account"("userId");
`;

export function ensureSchema(db: Database): void {
  db.exec(DDL_SCHEMA);

  // Migrasi aman untuk database eksisting agar kolom jenis ujian tersedia
  const gradeColumns = db
    .query("PRAGMA table_info(grade_notes)")
    .all() as { name: string }[];
  const colNames = new Set(gradeColumns.map((col) => col.name));
  if (!colNames.has("assessment_type")) {
    db.exec(
      "ALTER TABLE grade_notes ADD COLUMN assessment_type TEXT NOT NULL DEFAULT 'UH'"
    );
  }
  if (!colNames.has("assessment_title")) {
    db.exec("ALTER TABLE grade_notes ADD COLUMN assessment_title TEXT");
  }

  const scheduleColumns = db
    .query("PRAGMA table_info(schedules)")
    .all() as { name: string }[];
  const scheduleColNames = new Set(scheduleColumns.map((col) => col.name));
  if (!scheduleColNames.has("teacher_id")) {
    db.exec("ALTER TABLE schedules ADD COLUMN teacher_id TEXT");
  }
  db.exec(`
    UPDATE schedules
    SET teacher_id = (
      SELECT u.id FROM users u
      WHERE u.role = 'TEACHER'
        AND LOWER(TRIM(u.name)) = LOWER(TRIM(schedules.teacher_name))
      LIMIT 1
    )
    WHERE teacher_id IS NULL AND teacher_name IS NOT NULL
  `);

  const userColumns = db
    .query("PRAGMA table_info(users)")
    .all() as { name: string }[];
  if (!userColumns.some((col) => col.name === "is_active")) {
    db.exec("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
  }

  const classColumns = db
    .query("PRAGMA table_info(classes)")
    .all() as { name: string }[];
  if (!classColumns.some((col) => col.name === "is_active")) {
    db.exec("ALTER TABLE classes ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
  }

  const invoiceColumns = db
    .query("PRAGMA table_info(invoices)")
    .all() as { name: string }[];
  if (!invoiceColumns.some((col) => col.name === "billing_month")) {
    db.exec("ALTER TABLE invoices ADD COLUMN billing_month TEXT");
  }

  // Pastikan baris default school_settings tersedia (mengikuti env jika disetel)
  const existingSchool = db
    .query("SELECT id FROM school_settings WHERE id = 'default'")
    .get();
  if (!existingSchool) {
    const isDemo = process.env.SCHOOL_DEMO_MODE === "true" ? 1 : 0;
    const schoolName =
      process.env.SCHOOL_NAME?.trim() || DEFAULT_SCHOOL_CONFIG.school_name;
    const schoolSubtitle =
      process.env.SCHOOL_SUBTITLE?.trim() ||
      DEFAULT_SCHOOL_CONFIG.school_subtitle ||
      null;
    const bankName =
      process.env.SCHOOL_BANK_NAME?.trim() || DEFAULT_SCHOOL_CONFIG.bank_name;
    const bankAccountNo =
      process.env.SCHOOL_BANK_ACCOUNT_NO?.trim() ||
      DEFAULT_SCHOOL_CONFIG.bank_account_no;
    const bankAccountHolder =
      process.env.SCHOOL_BANK_ACCOUNT_HOLDER?.trim() || schoolName;
    const receiptFooterNote =
      process.env.SCHOOL_RECEIPT_FOOTER_NOTE?.trim() ||
      DEFAULT_SCHOOL_CONFIG.receipt_footer_note;

    db.query(
      `INSERT INTO school_settings (
         id, school_name, school_subtitle, bank_name, bank_account_no,
         bank_account_holder, receipt_footer_note, is_demo_mode
       ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      schoolName,
      schoolSubtitle,
      bankName,
      bankAccountNo,
      bankAccountHolder,
      receiptFooterNote,
      isDemo
    );
  }

  // Catat versi migrasi yang sudah diterapkan
  const migrations = [
    "001_initial_schema",
    "002_grade_assessment_columns",
    "003_school_settings_v110",
    "004_v120_attachments_master_bulk",
  ];
  const insertMig = db.query(
    "INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)"
  );
  for (const version of migrations) {
    insertMig.run(version);
  }
}

export function getSchoolConfig(db: Database): SchoolConfig {
  const row = db
    .query(
      `SELECT school_name, school_subtitle, bank_name, bank_account_no,
              bank_account_holder, receipt_footer_note, is_demo_mode, updated_at
       FROM school_settings
       WHERE id = 'default'`
    )
    .get() as {
    school_name: string;
    school_subtitle: string | null;
    bank_name: string;
    bank_account_no: string;
    bank_account_holder: string;
    receipt_footer_note: string;
    is_demo_mode: number;
    updated_at: string;
  } | null;

  if (!row) {
    return { ...DEFAULT_SCHOOL_CONFIG };
  }

  return {
    school_name: row.school_name,
    school_subtitle: row.school_subtitle,
    bank_name: row.bank_name,
    bank_account_no: row.bank_account_no,
    bank_account_holder: row.bank_account_holder,
    receipt_footer_note: row.receipt_footer_note,
    is_demo_mode: Boolean(row.is_demo_mode),
    updated_at: row.updated_at,
  };
}
