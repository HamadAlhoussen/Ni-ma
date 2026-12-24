import { auditLogs, db } from "@workspace/db";

type Executor = Pick<typeof db, "insert">;

export async function audit(
  tx: Executor,
  userId: number | null,
  action: string,
  entityType: string,
  entityId: number,
  details?: string,
): Promise<void> {
  await tx.insert(auditLogs).values({ userId, action, entityType, entityId, details, createdAt: new Date() });
}
