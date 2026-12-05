import { describe, expect, it } from "bun:test";
import { Role } from "@neoschola/shared";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { signJwt } from "../src/lib/auth";

describe("sensitive action audit", () => {
  it("records successful actions without secrets, blocks other roles, and is append-only", async () => {
    const db = createDatabase({ inMemory: true });
    try {
      ensureSchema(db);
      await seedDatabase(db, { force: true });
      const app = createApp(db);
      const token = async (sub: string, role: Role) => signJwt({ sub, email: `${sub}@example.test`, role });
      const admin = await token("usr_admin", Role.ADMIN);
      const guardian = await token("usr_budi", Role.GUARDIAN);
      const teacher = await token("usr_ani", Role.TEACHER);
      const headers = (value: string) => ({ Authorization: `Bearer ${value}`, "Content-Type": "application/json" });
      expect((await app.request("/api/audit-logs", { headers: headers(guardian) })).status).toBe(403);
      expect((await app.request("/api/audit-logs", { headers: headers(teacher) })).status).toBe(403);
      expect((await app.request("/api/invoices/inv_1/verify", { method: "PATCH", headers: headers(guardian), body: JSON.stringify({ status: "PAID" }) })).status).toBe(403);
      db.run("UPDATE invoices SET status = 'WAITING_VERIFICATION', proof_note = 'test proof' WHERE id = 'inv_1'");
      expect((await app.request("/api/invoices/inv_1/verify", { method: "PATCH", headers: headers(admin), body: JSON.stringify({ status: "PAID" }) })).status).toBe(200);
      expect((await app.request("/api/leave-requests/lvr_2/review", { method: "PATCH", headers: headers(teacher), body: JSON.stringify({ status: "APPROVED" }) })).status).toBe(200);
      expect((await app.request("/api/auth/reset-password", { method: "POST", headers: headers(admin), body: JSON.stringify({ user_id: "usr_ani", new_password: "ExampleSecret2026!" }) })).status).toBe(200);
      expect((await app.request("/api/teachers/usr_ani/reset-password", { method: "POST", headers: headers(admin) })).status).toBe(200);
      expect((await app.request("/api/classes/cls_4a", { method: "DELETE", headers: headers(admin) })).status).toBe(200);
      const response = await app.request("/api/audit-logs", { headers: headers(admin) });
      const { logs } = await response.json();
      expect(logs).toHaveLength(5);
      expect(logs.map((log: any) => log.action).sort()).toEqual(["CLASS_ARCHIVE", "INVOICE_PAID", "LEAVE_APPROVED", "PASSWORD_RESET", "PASSWORD_RESET"]);
      expect(logs.every((log: any) => log.created_at.endsWith("+07:00"))).toBe(true);
      expect(JSON.stringify(logs)).not.toContain("ExampleSecret2026!");
      expect(() => db.run("UPDATE audit_logs SET action = 'changed' ")).toThrow();
      expect(() => db.run("DELETE FROM audit_logs")).toThrow();
    } finally {
      db.close();
    }
  });
});
