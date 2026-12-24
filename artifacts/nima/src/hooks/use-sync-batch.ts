import { useQueryClient } from '@tanstack/react-query';
import {
  getGetBatchQueryKey,
  getGetClaimQueryKey,
  type BatchDetail,
} from '@workspace/api-client-react';
import { isPrivateQuery } from '@/lib/auth';

/** Applies a mutation result at once, then refreshes every operational query. */
export function useSyncBatch() {
  const client = useQueryClient();
  const refresh = () =>
    void client.invalidateQueries({ predicate: isPrivateQuery });
  const apply = async (detail: BatchDetail) => {
    const batchKey = getGetBatchQueryKey(detail.batch.id);
    // A poll that started before the change must not overwrite it.
    await client.cancelQueries({ queryKey: batchKey });
    client.setQueryData(batchKey, detail);
    if (detail.claim) {
      const claimKey = getGetClaimQueryKey(detail.claim.id);
      await client.cancelQueries({ queryKey: claimKey });
      client.setQueryData(claimKey, detail);
    }
    refresh();
  };
  return { apply, refresh };
}
