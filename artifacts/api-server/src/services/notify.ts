import { eq } from "drizzle-orm";
import { db, notifications, users } from "@workspace/db";

type Executor = Pick<typeof db, "insert" | "select">;
type Type = "new_batch" | "batch_update" | "reminder" | "expired";

export async function notify(
  tx: Executor,
  userIds: number[],
  batchId: number,
  type: Type,
  title: string,
  message: string,
) {
  if (!userIds.length) return;
  await tx.insert(notifications).values(
    [...new Set(userIds)].map((userId) => ({ userId, batchId, type, title, message, createdAt: new Date() })),
  );
}

export async function adminIds(tx: Executor): Promise<number[]> {
  const result = await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  return result.map((r) => r.id);
}
