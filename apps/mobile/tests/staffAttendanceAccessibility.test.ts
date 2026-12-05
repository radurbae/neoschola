import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const screen = readFileSync(resolve(import.meta.dir, "../src/features/staff/StaffAttendanceScreen.tsx"), "utf8");
const interaction = readFileSync(resolve(import.meta.dir, "../src/components/ui/interactions.tsx"), "utf8");

describe("Staff attendance accessibility", () => {
  test("exposes the selected class and each student's attendance as radio state", () => {
    expect(screen).toContain('accessibilityLabel="Pilih rombel atau kelas"');
    expect(screen).toContain('accessibilityState={{ checked: isSelected }}');
    expect(screen).toContain('accessibilityLabel={`Status presensi ${student.student_name}`}');
    for (const status of ["HADIR", "SAKIT", "IZIN", "ALPA"]) {
      expect(screen).toContain(`checked: currentStatus === AttendanceStatus.${status}, disabled: !canSubmit`);
    }
    expect(screen.match(/accessibilityRole="radio"/g)).toHaveLength(5);
  });

  test("provides a cancellable single-activation confirmation and keyboard route", () => {
    expect(screen).toContain('title="Konfirmasi semua hadir"');
    expect(screen).toContain('title="Batal" variant="outline" onPress={() => setConfirmAllOpen(false)}');
    expect(screen).toContain('setConfirmAllOpen(false); handleMarkAllHadir();');
    expect(interaction).toContain('if (onAccessibleActivate) onAccessibleActivate();');
  });
});
