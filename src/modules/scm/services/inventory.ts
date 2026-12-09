/**
 * Inventory services — [Proposed], Section 10.
 * Receiving (GRN), warehouse stock, stock movements, E-commerce availability.
 */
import { ShipmentStatus, StockMovementType, SyncStatus } from '../domain/enums';
import { scmStore } from '../mock/store';
import { syncProductAvailability } from './ecommerceAdapter';
import { derivedInTransitByProduct, availableToSell } from '../domain/derived';
import type { ActionResult } from './index';
import type { Grn, StockItem, StockLot, StockMovement } from '../domain/types';

const delay = (): Promise<void> =>
  new Promise((r) => setTimeout(r, 300 + Math.round(Math.random() * 300)));

// ─────────────────────────────────────────────────────────────────────────────
// Receiving (GRN)
// ─────────────────────────────────────────────────────────────────────────────

export interface GrnLineInput {
  proformaLineId: string;
  productId: string;
  expected: number;
  received: number;
  damaged: number;
  held: boolean;
  holdReason?: string;
}

export async function createGrn(
  orderId: string,
  shipmentId: string,
  warehouseId: string,
  lines: GrnLineInput[],
  receivedBy: string,
  notes: string | undefined,
  roleLabel: string,
): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  const order = db.orders[orderId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  if (shipment.status !== ShipmentStatus.DeliveredToWarehouse)
    return { ok: false, message: 'GRN can only be created for shipments at "Delivered to Warehouse".' };

  if (lines.some(l => l.received < 0 || l.damaged < 0))
    return { ok: false, message: 'Quantities cannot be negative.' };
  if (lines.some(l => l.damaged > l.received))
    return { ok: false, message: 'Damaged quantity cannot exceed received quantity.' };

  // Check COC hold: only if COC and Import Release Permit have NOT been recorded
  const customs = order?.customsId ? db.customs[order.customsId] : undefined;
  const cocRecorded = !!(customs?.coc?.cocDocRef && customs.coc.importReleasePermitRef);

  const grnId = scmStore.nextId('GRN');

  scmStore.mutate((draft) => {
    const grnLines = lines.map(l => {
      const product = draft.products[l.productId];
      // COC hold only if COC/IRP not yet recorded (fix 1)
      const needsCocHold = (product?.cocRequired ?? false) && !cocRecorded;
      // Damaged units are always held with reason "Damaged" (fix 2)
      const heldForDamage = l.damaged > 0;
      const isHeld = l.held || needsCocHold || heldForDamage;
      const holdReason = needsCocHold
        ? 'Awaiting COC and Import Release Permit (WF 8)'
        : heldForDamage
        ? 'Damaged'
        : l.holdReason;
      return {
        proformaLineId: l.proformaLineId,
        qty: l.received,
        damaged: l.damaged,
        held: isHeld,
        holdReason,
      };
    });

    const grn: Grn = { id: grnId, shipmentId, warehouseId, lines: grnLines, receivedBy, date: draft.demoToday, notes };
    draft.grns[grnId] = grn;

    // Create stock lots and update StockItem figures (fix 2: onHand = all received, held = subset)
    for (const l of grnLines) {
      const product = lines.find(li => li.proformaLineId === l.proformaLineId);
      if (!product) continue;
      const productId = product.productId;

      const lotId = scmStore.nextId('LOT');
      draft.stockLots[lotId] = {
        id: lotId, grnId, productId, warehouseId,
        qtyReceived: l.qty,
        qtyDamaged: l.damaged,
        held: l.held,
        holdReason: l.holdReason,
        receivedDate: draft.demoToday,
      };

      // On hand = ALL received units (including damaged); held = units not usable
      const heldQty = l.held ? l.qty : l.damaged; // if whole line held: all; else just damaged
      const existingKey = Object.keys(draft.stockItems).find(
        k => draft.stockItems[k]!.productId === productId && draft.stockItems[k]!.warehouseId === warehouseId
      );

      if (existingKey) {
        const si = draft.stockItems[existingKey]!;
        si.onHand += l.qty;                        // all received units
        si.held = Math.min(si.onHand, si.held + heldQty); // held ≤ onHand
      } else {
        draft.stockItems[`SI-${productId}-${warehouseId}`] = {
          id: `SI-${productId}-${warehouseId}`,
          productId, warehouseId,
          onHand: l.qty,                           // all received
          reserved: 0,
          held: heldQty,
          availableOnline: false,
          sync: { status: SyncStatus.Pending, attempts: 0 },
        };
      }

      // Stock movement — Receipt records the full received qty
      const mvId = scmStore.nextId('SM');
      draft.stockMovements[mvId] = {
        id: mvId, productId, warehouseId,
        type: StockMovementType.Receipt,
        ref: grnId, qty: l.qty,
        date: draft.demoToday,
      };
    }

    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.Received;
    draft.activityLog.push({
      id: `A${Date.now()}`, entityType: 'shipment', entityId: shipmentId,
      timestamp: new Date().toISOString(), actorRole: roleLabel,
      action: `GRN created (${grnId}): ${lines.length} line(s) received in ${draft.warehouses[warehouseId]?.name ?? warehouseId}`,
      to: ShipmentStatus.Received,
    });
  });

  return { ok: true, message: `GRN ${grnId} created. Shipment marked Received.`, id: grnId };
}

// ─────────────────────────────────────────────────────────────────────────────
// Stock reads
// ─────────────────────────────────────────────────────────────────────────────

export interface StockRow {
  stockItemId: string;
  productId: string;
  productName: string;
  sku: string;
  hsCode: string;
  warehouseId: string;
  warehouseName: string;
  onHand: number;
  reserved: number;
  held: number;
  inTransit: number;   // derived from open shipments
  available: number;   // derived: max(0, onHand - reserved - held)
  availableOnline: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt?: string;
  cocRequired: boolean;
}

export async function listStock(): Promise<StockRow[]> {
  await delay();
  const db = scmStore.getSnapshot();
  const inTransitMap = derivedInTransitByProduct(db);
  return Object.values(db.stockItems).map(si => {
    const product = db.products[si.productId];
    const warehouse = db.warehouses[si.warehouseId];
    const inTransit = inTransitMap.get(si.productId) ?? 0;
    return {
      stockItemId: si.id,
      productId: si.productId,
      productName: product?.description ?? si.productId,
      sku: product?.sku ?? si.productId,
      hsCode: product?.hsCode ?? '—',
      warehouseId: si.warehouseId,
      warehouseName: warehouse?.name ?? si.warehouseId,
      onHand: si.onHand,
      reserved: si.reserved,
      held: si.held,
      inTransit,
      available: availableToSell(si),
      availableOnline: si.availableOnline,
      syncStatus: si.sync.status,
      lastSyncedAt: si.sync.lastSyncedAt,
      cocRequired: product?.cocRequired ?? false,
    };
  });
}

export async function listStockMovements(
  productId?: string,
  warehouseId?: string,
): Promise<StockMovement[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.stockMovements)
    .filter(m => (!productId || m.productId === productId) && (!warehouseId || m.warehouseId === warehouseId))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function listLots(
  productId?: string,
  warehouseId?: string,
): Promise<StockLot[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.stockLots)
    .filter(l => (!productId || l.productId === productId) && (!warehouseId || l.warehouseId === warehouseId))
    .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate));
}

export async function listGrns(shipmentId?: string): Promise<Grn[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.grns)
    .filter(g => !shipmentId || g.shipmentId === shipmentId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ─────────────────────────────────────────────────────────────────────────────
// Stock movements — Transfer and Adjustment
// ─────────────────────────────────────────────────────────────────────────────

export async function createTransfer(
  productId: string,
  fromWarehouseId: string,
  toWarehouseId: string,
  qty: number,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  if (qty <= 0) return { ok: false, message: 'Transfer quantity must be positive.' };

  const fromKey = Object.keys(db.stockItems).find(
    k => db.stockItems[k]!.productId === productId && db.stockItems[k]!.warehouseId === fromWarehouseId
  );
  if (!fromKey) return { ok: false, message: 'No stock found for this product at the source warehouse.' };
  const fromItem = db.stockItems[fromKey]!;
  const avail = Math.max(0, fromItem.onHand - fromItem.reserved - fromItem.held);
  if (qty > avail) return { ok: false, message: `Only ${avail} units available to transfer (on hand ${fromItem.onHand} − reserved ${fromItem.reserved} − held ${fromItem.held}).` };

  const ref = scmStore.nextId('TRF');
  scmStore.mutate((draft) => {
    const from = draft.stockItems[fromKey!]!;
    from.onHand -= qty;

    const toKey = Object.keys(draft.stockItems).find(
      k => draft.stockItems[k]!.productId === productId && draft.stockItems[k]!.warehouseId === toWarehouseId
    );
    if (toKey) {
      draft.stockItems[toKey]!.onHand += qty;
    } else {
      const newSi: StockItem = {
        id: `SI-${productId}-${toWarehouseId}`,
        productId,
        warehouseId: toWarehouseId,
        onHand: qty,
        reserved: 0,
        held: 0,
        availableOnline: false,
        sync: { status: SyncStatus.Pending, attempts: 0 },
      };
      draft.stockItems[newSi.id] = newSi;
    }
    // Movement records
    const outMv: StockMovement = { id: scmStore.nextId('SM'), productId, warehouseId: fromWarehouseId, type: StockMovementType.Transfer, ref, qty: -qty, date: draft.demoToday };
    const inMv: StockMovement = { id: scmStore.nextId('SM'), productId, warehouseId: toWarehouseId, type: StockMovementType.Transfer, ref, qty, date: draft.demoToday };
    draft.stockMovements[outMv.id] = outMv;
    draft.stockMovements[inMv.id] = inMv;
    draft.activityLog.push({ id: `A${Date.now()}`, entityType: 'order', entityId: productId, timestamp: new Date().toISOString(), actorRole: roleLabel, action: `Stock transfer ${ref}: ${qty} × ${productId} from ${fromWarehouseId} → ${toWarehouseId}` });
  });
  return { ok: true, message: `Transfer ${ref} recorded.` };
}

export async function createAdjustment(
  productId: string,
  warehouseId: string,
  qty: number, // signed — positive = add, negative = remove
  reasonCode: string,
  approvedBy: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const key = Object.keys(db.stockItems).find(
    k => db.stockItems[k]!.productId === productId && db.stockItems[k]!.warehouseId === warehouseId
  );
  if (!key) return { ok: false, message: 'No stock found for this product + warehouse.' };
  const item = db.stockItems[key]!;
  if (item.onHand + qty < 0)
    return { ok: false, message: `Adjustment would result in negative stock (current on hand: ${item.onHand}).` };

  const ref = scmStore.nextId('ADJ');
  scmStore.mutate((draft) => {
    draft.stockItems[key!]!.onHand += qty;
    const mv: StockMovement = {
      id: scmStore.nextId('SM'),
      productId,
      warehouseId,
      type: StockMovementType.Adjustment,
      ref,
      qty,
      reasonCode,
      approval: { by: approvedBy, date: draft.demoToday },
      date: draft.demoToday,
    };
    draft.stockMovements[mv.id] = mv;
    draft.activityLog.push({ id: `A${Date.now()}`, entityType: 'order', entityId: productId, timestamp: new Date().toISOString(), actorRole: roleLabel, action: `Stock adjustment ${ref}: ${qty > 0 ? '+' : ''}${qty} × ${productId} at ${warehouseId} (reason: ${reasonCode}, approved by ${approvedBy})` });
  });
  return { ok: true, message: `Adjustment ${ref} recorded.` };
}

// ─────────────────────────────────────────────────────────────────────────────
// E-commerce availability toggle
// ─────────────────────────────────────────────────────────────────────────────

export async function toggleAvailableOnline(
  stockItemId: string,
  available: boolean,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const item = db.stockItems[stockItemId];
  if (!item) return { ok: false, message: 'Stock item not found.' };

  if (available) {
    const avail = availableToSell(item);
    if (avail <= 0)
      return { ok: false, message: 'Cannot mark as available online: Available to sell is zero (on hand minus reserved and held).' };
  }

  scmStore.mutate((draft) => {
    const si = draft.stockItems[stockItemId];
    if (si) {
      si.availableOnline = available;
      si.sync.status = SyncStatus.Pending;
      si.sync.attempts = 0;
    }
    draft.activityLog.push({ id: `A${Date.now()}`, entityType: 'order', entityId: stockItemId, timestamp: new Date().toISOString(), actorRole: roleLabel, action: `E-commerce availability set to ${available ? 'available' : 'unavailable'} for stock item ${stockItemId}` });
  });

  // Auto-sync immediately
  return syncProductAvailability(stockItemId, roleLabel);
}

export { syncProductAvailability };

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard inventory KPIs
// ─────────────────────────────────────────────────────────────────────────────

export interface InventoryKpis {
  inTransit: number;      // units in open shipments, never sellable
  onHand: number;
  held: number;
  reserved: number;
  available: number;      // derived: on hand - reserved - held
  syncHealth: { total: number; synced: number; failing: number; pending: number };
}

export function computeInventoryKpis(): InventoryKpis {
  const db = scmStore.getSnapshot();
  const items = Object.values(db.stockItems);
  const inTransitMap = derivedInTransitByProduct(db);
  const totalInTransit = Array.from(inTransitMap.values()).reduce((s, v) => s + v, 0);

  return {
    inTransit: totalInTransit,
    onHand: items.reduce((s, i) => s + i.onHand, 0),
    held: items.reduce((s, i) => s + i.held, 0),
    reserved: items.reduce((s, i) => s + i.reserved, 0),
    available: items.reduce((s, i) => s + availableToSell(i), 0),
    syncHealth: {
      total: items.length,
      synced: items.filter(i => i.sync.status === SyncStatus.Success).length,
      failing: items.filter(i => i.sync.status === SyncStatus.Failure).length,
      pending: items.filter(i => i.sync.status === SyncStatus.Pending).length,
    },
  };
}
