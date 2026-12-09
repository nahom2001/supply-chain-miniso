/**
 * EcommerceSyncAdapter interface and mock implementation.
 * [Proposed] — Section 10. No calls to the real E-commerce app.
 * The mock simulates success/failure/retry with a configurable failure rate.
 */
import { SyncStatus } from '../domain/enums';
import { scmStore } from '../mock/store';

export interface SyncResult {
  status: SyncStatus;
  message: string;
  timestamp: string;
}

/** All sync adapters must implement this interface. */
export interface EcommerceSyncAdapter {
  sync(productId: string, availableQty: number, available: boolean): Promise<SyncResult>;
}

/** Mock implementation: deterministic — fails only when simulateSyncFailure flag is set, then resets it. */
class MockEcommerceSyncAdapter implements EcommerceSyncAdapter {
  async sync(productId: string, availableQty: number, available: boolean): Promise<SyncResult> {
    await new Promise((r) => setTimeout(r, 400 + Math.round(Math.random() * 300)));
    const shouldFail = scmStore.getSnapshot().simulateSyncFailure;
    if (shouldFail) {
      // Reset the flag so subsequent syncs succeed
      scmStore.mutate((draft) => { draft.simulateSyncFailure = false; });
      return {
        status: SyncStatus.Failure,
        message: `Simulated sync failure for ${productId} (qty ${availableQty}, available: ${available}). Flag reset — next sync will succeed.`,
        timestamp: new Date().toISOString(),
      };
    }
    return {
      status: SyncStatus.Success,
      message: `Synced ${productId}: qty=${availableQty}, available=${available}`,
      timestamp: new Date().toISOString(),
    };
  }
}

export const ecommerceSyncAdapter: EcommerceSyncAdapter = new MockEcommerceSyncAdapter();

/** Push availability for a single SKU and update the store with the result. */
export async function syncProductAvailability(
  stockItemId: string,
  roleLabel: string,
): Promise<{ ok: boolean; message: string }> {
  const db = scmStore.getSnapshot();
  const item = db.stockItems[stockItemId];
  if (!item) return { ok: false, message: 'Stock item not found.' };
  if (item.held > 0 && item.onHand <= item.held + item.reserved)
    return { ok: false, message: 'All on-hand stock is held or reserved. Cannot publish as available.' };

  const availableQty = Math.max(0, item.onHand - item.reserved - item.held);
  const result = await ecommerceSyncAdapter.sync(item.productId, availableQty, item.availableOnline && availableQty > 0);

  scmStore.mutate((draft) => {
    const si = draft.stockItems[stockItemId];
    if (si) {
      si.sync = {
        status: result.status,
        lastSyncedAt: draft.demoToday,
        attempts: result.status === SyncStatus.Failure ? (si.sync.attempts + 1) : 0,
      };
    }
    draft.activityLog.push({
      id: `SY${Date.now()}`,
      entityType: 'order',
      entityId: stockItemId,
      timestamp: result.timestamp,
      actorRole: roleLabel,
      action: `E-commerce sync: ${result.message}`,
    });
  });

  return {
    ok: result.status === SyncStatus.Success,
    message: result.message,
  };
}
