import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve(import.meta.dir, "../src/features/staff/MasterDataSheet.tsx"), "utf8");

describe("Master data confirmation", () => {
  test("requires confirmation before resetting or deleting, and cancel only clears selection", () => {
    expect(source).toContain('onPress={() => setConfirmation({ kind: "reset", teacher: t })}');
    expect(source).toContain('onPress={() => setConfirmation({ kind: "delete", schedule: sch })}');
    expect(source).toContain('title="Batal" variant="outline" onPress={() => setConfirmation(null)}');
    expect(source).toContain('if (target.kind === "reset") void handleResetTeacherPassword(target.teacher)');
    expect(source).toContain('else void handleDeleteSchedule(target.schedule)');
    for (const detail of ["teacher.name", "schedule.class_name", "schedule.subject", "schedule.day_of_week", "schedule.start_time", "schedule.end_time"]) {
      expect(source).toContain(`confirmation.${detail}`);
    }
  });
});
