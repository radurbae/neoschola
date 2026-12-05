import type { Database } from "bun:sqlite";

export function recordAudit(db: Database, actorId: string, action: string, targetId: string): void {
  db.run("INSERT INTO audit_logs (id, actor_id, action, target_id) VALUES (?, ?, ?, ?)",
    [crypto.randomUUID(), actorId, action, targetId]);
}
