import { recordAudit } from "../lib/audit";
import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { Role, UpdateSchoolConfigRequestSchema } from "@neoschola/shared";
import type { AppEnv } from "../app";
import { getSchoolConfig } from "../db/schema";
import { requireAuth, requireRole } from "../middleware/auth";

export function createSchoolRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", requireAuth(db), (c) => {
    const school = getSchoolConfig(db);
    return c.json({ school });
  });

  router.patch("/", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdateSchoolConfigRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.errors[0]?.message ||
              "api.school.invalidConfig",
          },
        },
        400
      );
    }

    const {
      school_name,
      school_subtitle,
      bank_name,
      bank_account_no,
      bank_account_holder,
      receipt_footer_note,
    } = parsed.data;

    db.transaction(() => {
      db.query(
        `UPDATE school_settings
         SET school_name = ?,
             school_subtitle = ?,
             bank_name = ?,
             bank_account_no = ?,
             bank_account_holder = ?,
             receipt_footer_note = ?,
             updated_at = datetime('now')
         WHERE id = 'default'`
      ).run(
        school_name,
        school_subtitle ?? null,
        bank_name,
        bank_account_no,
        bank_account_holder,
        receipt_footer_note
      );
      recordAudit(db, c.get("user").id, "SCHOOL_UPDATE", "default");
    })();

    return c.json({ school: getSchoolConfig(db) });
  });

  return router;
}
