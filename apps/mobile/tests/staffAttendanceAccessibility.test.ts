import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const screen = readFileSync(resolve(import.meta.dir, "../src/features/staff/StaffAttendanceScreen.tsx"), "utf8");
const row = readFileSync(resolve(import.meta.dir, "../src/features/attendance/StudentAttendanceRow.tsx"), "utf8");
const interaction = readFileSync(resolve(import.meta.dir, "../src/components/ui/interactions.tsx"), "utf8");

describe("Staff attendance accessibility", () => {
  test("exposes the selected class and each student's attendance as radio state", () => {
    expect(screen).toContain('accessibilityLabel={t("attStaff.classPicker.groupA11y")}');
    expect(screen).toContain('accessibilityState={{ checked: isSelected }}');
    expect(row).toContain('t("attRow.statusGroupA11y"');
    for (const status of ["HADIR", "SAKIT", "IZIN", "ALPA"]) {
      expect(row).toContain(`AttendanceStatus.${status}`);
    }
    for (const key of ["present", "sick", "leave", "absent"]) {
      expect(row).toContain(`t("attendance.status.${key}")`);
    }
    expect(row).toContain("checked: status === option.status, disabled: !canSubmit");
    expect(row.match(/status: AttendanceStatus\./g)).toHaveLength(4);
    expect(row.match(/accessibilityRole="radio"/g)).toHaveLength(1);
    expect(screen.match(/accessibilityRole="radio"/g)).toHaveLength(1);
  });

  test("marks every student present in a single activation", () => {
    expect(screen).toContain('title={t("attStaff.markAll")}');
    expect(screen).toContain("onPress={handleMarkAllHadir}");
    expect(screen).not.toContain("HoldToConfirmButton");
    expect(screen).not.toContain("attStaff.markAllConfirm");
    expect(interaction).toContain('if (onAccessibleActivate) onAccessibleActivate();');
  });
});
