import { UNIT_MEASURES } from './types.ts';
import type {
  BoticaConfig,
  BoticaState,
  KardexMovement,
  Medicine,
  MedicineLot,
  Purchase,
  PurchaseItem,
  ReceiptType,
  Sale,
  SaleItem,
  SaleModality,
  UnitMeasure,
} from './types.ts';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPEN(amount: number): string {
  return `S/ ${round2(amount).toFixed(2)}`;
}

export function formatDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateStr: string, days: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function daysUntilExpiry(expiryDate: string, todayStr: string = formatDateISO()): number {
  if (!expiryDate) return 9999;
  const [ey, em, ed] = expiryDate.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const exp = new Date(ey, (em || 1) - 1, ed || 1);
  const tod = new Date(ty, (tm || 1) - 1, td || 1);
  return Math.round((exp.getTime() - tod.getTime()) / (1000 * 60 * 60 * 24));
}

export interface ExpiryAlertRow {
  medicineId: string;
  digemidCode: string;
  medicineName: string;
  lotId: string;
  lotNumber: string;
  expiryDate: string;
  quantity: number;
  daysRemaining: number;
  status: 'VENCIDO' | 'CRITICO' | 'PROXIMO' | 'VIGENTE';
  label: string;
}

export const EXPIRY_ALERT_DAYS = 30;

export function getLotExpiryStatus(
  expiryDate: string,
  alertDays: number = EXPIRY_ALERT_DAYS,
  todayStr: string = formatDateISO()
): { status: 'VENCIDO' | 'CRITICO' | 'PROXIMO' | 'VIGENTE'; daysRemaining: number; label: string } {
  const days = daysUntilExpiry(expiryDate, todayStr);
  if (days < 0) {
    return { status: 'VENCIDO', daysRemaining: days, label: '¡VENCIDO!' };
  }
  if (days === 0) {
    return { status: 'CRITICO', daysRemaining: 0, label: 'Vence hoy' };
  }
  if (days <= EXPIRY_ALERT_DAYS) {
    return { status: 'CRITICO', daysRemaining: days, label: `En ${days} días` };
  }
  if (days <= alertDays) {
    return { status: 'PROXIMO', daysRemaining: days, label: `En ${days} días` };
  }
  return { status: 'VIGENTE', daysRemaining: days, label: 'Lote vigente' };
}

export function getExpiringLots(
  medicines: Medicine[],
  alertDays: number = EXPIRY_ALERT_DAYS,
  todayStr: string = formatDateISO()
): ExpiryAlertRow[] {
  const rows: ExpiryAlertRow[] = [];
  for (const med of medicines) {
    if (!med.active) continue;
    for (const lot of med.lots) {
      if (lot.quantity <= 0) continue;
      const info = getLotExpiryStatus(lot.expiryDate, alertDays, todayStr);
      if (info.daysRemaining <= alertDays) {
        rows.push({
          medicineId: med.id,
          digemidCode: med.digemidCode,
          medicineName: med.name,
          lotId: lot.id,
          lotNumber: lot.lotNumber,
          expiryDate: lot.expiryDate,
          quantity: lot.quantity,
          daysRemaining: info.daysRemaining,
          status: info.status,
          label: info.label,
        });
      }
    }
  }
  return rows.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function getPrimaryLotSummary(
  medicine: Medicine,
  alertDays: number = EXPIRY_ALERT_DAYS,
  todayStr: string = formatDateISO()
): { status: 'VENCIDO' | 'CRITICO' | 'PROXIMO' | 'VIGENTE' | 'SIN_LOTE'; label: string; lotNumber: string; expiryDate: string } {
  const activeLots = medicine.lots
    .filter((l) => l.quantity > 0)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  if (activeLots.length === 0) {
    return { status: 'SIN_LOTE', label: 'Sin lote activo', lotNumber: '-', expiryDate: '-' };
  }
  const earliest = activeLots[0];
  const st = getLotExpiryStatus(earliest.expiryDate, alertDays, todayStr);
  return {
    status: st.status,
    label: st.label,
    lotNumber: earliest.lotNumber,
    expiryDate: earliest.expiryDate,
  };
}

export type StockLevel = 'CRITICO' | 'RESERVA' | 'OPTIMO';

export function getStockLevel(stock: number): StockLevel {
  if (stock <= 5) return 'CRITICO';
  if (stock <= 10) return 'RESERVA';
  return 'OPTIMO';
}

export function formatCorrelative(receiptType: ReceiptType, config: BoticaConfig): string {
  if (receiptType === 'BOLETA') {
    return `B${String(config.nextBoletaNumber).padStart(4, '0')}`;
  }
  if (receiptType === 'FACTURA') {
    return `F${String(config.nextFacturaNumber).padStart(4, '0')}`;
  }
  return `NV${String(config.nextNotaVentaNumber).padStart(4, '0')}`;
}

export function formatMedicineId(num: number): string {
  return `M${String(num).padStart(6, '0')}`;
}

export function formatPurchaseCode(num: number): string {
  return `C${String(num).padStart(5, '0')}`;
}

export function computeModalityPricing(
  medicine: Medicine,
  modality: SaleModality,
  quantity: number,
  discountPercent: number
): {
  unitPrice: number;
  unitsPerSelection: number;
  unitsToDeduct: number;
  subtotal: number;
  unitMeasureLabel: string;
} {
  const safeQty = Math.max(0, quantity);
  const safeDisc = Math.min(100, Math.max(0, discountPercent));

  let unitPrice = medicine.unitPrice;
  let unitsPerSelection = 1;
  let unitMeasureLabel: string = medicine.unitMeasure;

  if (modality === 'BLISTER') {
    unitPrice = medicine.blisterPrice > 0 ? medicine.blisterPrice : round2(medicine.unitPrice * medicine.unitsPerBlister);
    unitsPerSelection = Math.max(1, medicine.unitsPerBlister);
    unitMeasureLabel = `BLISTER (${unitsPerSelection}u)`;
  } else if (modality === 'CAJA') {
    unitPrice = medicine.boxPrice > 0 ? medicine.boxPrice : round2(medicine.unitPrice * medicine.unitsPerBox);
    unitsPerSelection = Math.max(1, medicine.unitsPerBox);
    unitMeasureLabel = `CAJA (${unitsPerSelection}u)`;
  }

  const gross = unitPrice * safeQty;
  const subtotal = round2(gross * (1 - safeDisc / 100));

  return {
    unitPrice: round2(unitPrice),
    unitsPerSelection,
    unitsToDeduct: safeQty * unitsPerSelection,
    subtotal,
    unitMeasureLabel,
  };
}

export function calculateChange(total: number, amountPaid: number): number {
  return round2(Math.max(0, amountPaid - total));
}

export function deductLotsFIFO(lots: MedicineLot[], unitsToDeduct: number): MedicineLot[] {
  const sorted = [...lots]
    .map((l) => ({ ...l }))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  let remaining = unitsToDeduct;

  for (const lot of sorted) {
    if (remaining <= 0) break;
    if (lot.quantity <= 0) continue;
    const take = Math.min(lot.quantity, remaining);
    lot.quantity -= take;
    remaining -= take;
  }

  return sorted;
}

export function restoreLotsQuantity(lots: MedicineLot[], unitsToRestore: number): MedicineLot[] {
  const copy = [...lots].map((l) => ({ ...l }));
  if (copy.length === 0) {
    return [
      {
        id: `lot-rest-${Date.now()}`,
        lotNumber: 'DEVOLUCION',
        expiryDate: addDaysISO(formatDateISO(), 365),
        quantity: unitsToRestore,
        purchasePrice: 0,
      },
    ];
  }
  // Restore to the latest expiry lot so stock remains usable
  const sortedIdx = copy
    .map((l, idx) => ({ l, idx }))
    .sort((a, b) => b.l.expiryDate.localeCompare(a.l.expiryDate));
  copy[sortedIdx[0].idx].quantity += unitsToRestore;
  return copy;
}

export function applySaleToState(
  state: BoticaState,
  saleInput: {
    receiptType: ReceiptType;
    date: string;
    paymentMethod: Sale['paymentMethod'];
    clientDoc: string;
    clientName: string;
    comment: string;
    items: SaleItem[];
    amountPaid: number;
    userId: string;
    username: string;
  }
): { nextState: BoticaState; createdSale: Sale } {
  const correlative = formatCorrelative(saleInput.receiptType, state.config);
  const total = round2(saleInput.items.reduce((acc, item) => acc + item.subtotal, 0));
  const change = calculateChange(total, saleInput.amountPaid);
  const nowIso = new Date().toISOString();

  const createdSale: Sale = {
    id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    correlative,
    receiptType: saleInput.receiptType,
    date: saleInput.date,
    timestamp: nowIso,
    paymentMethod: saleInput.paymentMethod,
    clientDoc: saleInput.clientDoc.trim() || '00000000',
    clientName: saleInput.clientName.trim() || 'CLIENTE VARIOS',
    comment: saleInput.comment.trim(),
    items: saleInput.items,
    total,
    amountPaid: round2(saleInput.amountPaid),
    change,
    userId: saleInput.userId,
    username: saleInput.username,
    status: 'COMPLETADA',
  };

  // Aggregate units deducted per medicine
  const deductions = new Map<string, number>();
  for (const item of saleInput.items) {
    deductions.set(item.medicineId, (deductions.get(item.medicineId) || 0) + item.unitsDeducted);
  }

  const newMovements: KardexMovement[] = [];
  const nextMedicines = state.medicines.map((med) => {
    const deduct = deductions.get(med.id);
    if (!deduct) return med;
    const nextStock = Math.max(0, med.stock - deduct);
    const nextLots = deductLotsFIFO(med.lots, deduct);
    newMovements.push({
      id: `kx-${Date.now()}-${med.id}-${Math.random().toString(36).slice(2, 5)}`,
      date: saleInput.date,
      timestamp: nowIso,
      medicineId: med.id,
      medicineName: med.name,
      type: 'SALIDA',
      referenceCode: correlative,
      quantity: -deduct,
      balanceAfter: nextStock,
      note: `Venta ${saleInput.receiptType} ${correlative} (${saleInput.clientName || 'Cliente varios'})`,
      username: saleInput.username,
    });
    return {
      ...med,
      stock: nextStock,
      lots: nextLots,
    };
  });

  const nextConfig: BoticaConfig = {
    ...state.config,
    nextBoletaNumber:
      saleInput.receiptType === 'BOLETA' ? state.config.nextBoletaNumber + 1 : state.config.nextBoletaNumber,
    nextFacturaNumber:
      saleInput.receiptType === 'FACTURA' ? state.config.nextFacturaNumber + 1 : state.config.nextFacturaNumber,
    nextNotaVentaNumber:
      saleInput.receiptType === 'NOTA DE VENTA'
        ? state.config.nextNotaVentaNumber + 1
        : state.config.nextNotaVentaNumber,
  };

  return {
    createdSale,
    nextState: {
      ...state,
      config: nextConfig,
      medicines: nextMedicines,
      sales: [createdSale, ...state.sales],
      kardexMovements: [...newMovements, ...state.kardexMovements],
    },
  };
}

export function voidSaleInState(
  state: BoticaState,
  correlative: string,
  username: string,
  reason: string = 'Anulación de comprobante en POS'
): { nextState: BoticaState; voidedSale: Sale | null; error?: string } {
  const normalized = correlative.trim().toUpperCase();
  const target = state.sales.find((s) => s.correlative.toUpperCase() === normalized);
  if (!target) {
    return { nextState: state, voidedSale: null, error: `No se encontró el comprobante ${normalized}` };
  }
  if (target.status === 'ANULADA') {
    return { nextState: state, voidedSale: null, error: `El comprobante ${normalized} ya fue anulado anteriormente` };
  }

  const restores = new Map<string, number>();
  for (const item of target.items) {
    restores.set(item.medicineId, (restores.get(item.medicineId) || 0) + item.unitsDeducted);
  }

  const nowIso = new Date().toISOString();
  const todayStr = formatDateISO();
  const newMovements: KardexMovement[] = [];

  const nextMedicines = state.medicines.map((med) => {
    const restoreQty = restores.get(med.id);
    if (!restoreQty) return med;
    const nextStock = med.stock + restoreQty;
    const nextLots = restoreLotsQuantity(med.lots, restoreQty);
    newMovements.push({
      id: `kx-void-${Date.now()}-${med.id}`,
      date: todayStr,
      timestamp: nowIso,
      medicineId: med.id,
      medicineName: med.name,
      type: 'AJUSTE_ANULACION',
      referenceCode: target.correlative,
      quantity: restoreQty,
      balanceAfter: nextStock,
      note: `Anulación de venta ${target.correlative}: ${reason}`,
      username,
    });
    return {
      ...med,
      stock: nextStock,
      lots: nextLots,
    };
  });

  const voidedSale: Sale = {
    ...target,
    status: 'ANULADA',
    voidReason: reason,
  };

  return {
    voidedSale,
    nextState: {
      ...state,
      medicines: nextMedicines,
      sales: state.sales.map((s) => (s.id === target.id ? voidedSale : s)),
      kardexMovements: [...newMovements, ...state.kardexMovements],
    },
  };
}

export function applyPurchaseToState(
  state: BoticaState,
  purchaseInput: {
    supplierId: string;
    supplierRuc: string;
    supplierName: string;
    receiptType: 'FACTURA' | 'BOLETA';
    receiptNumber: string;
    date: string;
    items: PurchaseItem[];
    userId: string;
    username: string;
  }
): { nextState: BoticaState; createdPurchase: Purchase } {
  const code = formatPurchaseCode(state.config.nextPurchaseNumber);
  const total = round2(purchaseInput.items.reduce((acc, i) => acc + i.subtotal, 0));
  const nowIso = new Date().toISOString();

  const createdPurchase: Purchase = {
    id: `pur-${Date.now()}`,
    code,
    supplierId: purchaseInput.supplierId,
    supplierRuc: purchaseInput.supplierRuc,
    supplierName: purchaseInput.supplierName,
    receiptType: purchaseInput.receiptType,
    receiptNumber: purchaseInput.receiptNumber.trim(),
    date: purchaseInput.date,
    items: purchaseInput.items,
    total,
    userId: purchaseInput.userId,
    username: purchaseInput.username,
  };

  const newMovements: KardexMovement[] = [];
  const nextMedicines = state.medicines.map((med) => {
    const matchingItems = purchaseInput.items.filter((i) => i.medicineId === med.id);
    if (matchingItems.length === 0) return med;

    let addedQty = 0;
    let latestCost = med.purchasePrice;
    const newLots = [...med.lots];

    for (const pi of matchingItems) {
      addedQty += pi.quantity;
      latestCost = pi.purchasePrice;
      newLots.push({
        id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lotNumber: pi.lotNumber,
        expiryDate: pi.expiryDate,
        quantity: pi.quantity,
        purchasePrice: pi.purchasePrice,
        purchaseCode: code,
      });
    }

    const nextStock = med.stock + addedQty;
    newMovements.push({
      id: `kx-pur-${Date.now()}-${med.id}`,
      date: purchaseInput.date,
      timestamp: nowIso,
      medicineId: med.id,
      medicineName: med.name,
      type: 'ENTRADA',
      referenceCode: code,
      quantity: addedQty,
      balanceAfter: nextStock,
      note: `Compra ${code} (${purchaseInput.receiptType} ${purchaseInput.receiptNumber})`,
      username: purchaseInput.username,
    });

    return {
      ...med,
      stock: nextStock,
      purchasePrice: round2(latestCost),
      lots: newLots,
    };
  });

  return {
    createdPurchase,
    nextState: {
      ...state,
      config: {
        ...state.config,
        nextPurchaseNumber: state.config.nextPurchaseNumber + 1,
      },
      medicines: nextMedicines,
      purchases: [createdPurchase, ...state.purchases],
      kardexMovements: [...newMovements, ...state.kardexMovements],
    },
  };
}

export function updatePurchaseInState(
  state: BoticaState,
  updatedPurchase: Purchase,
  username: string
): BoticaState {
  const original = state.purchases.find((p) => p.id === updatedPurchase.id);
  if (!original) return state;

  const oldByMed = new Map<string, number>();
  for (const item of original.items) {
    oldByMed.set(item.medicineId, (oldByMed.get(item.medicineId) || 0) + item.quantity);
  }

  const newByMed = new Map<string, PurchaseItem[]>();
  for (const item of updatedPurchase.items) {
    const arr = newByMed.get(item.medicineId) || [];
    arr.push(item);
    newByMed.set(item.medicineId, arr);
  }

  const affectedIds = new Set([...oldByMed.keys(), ...newByMed.keys()]);
  const nowIso = new Date().toISOString();
  const todayStr = formatDateISO();
  const newMovements: KardexMovement[] = [];

  const nextMedicines = state.medicines.map((med) => {
    if (!affectedIds.has(med.id)) return med;
    const oldQty = oldByMed.get(med.id) || 0;
    const newItems = newByMed.get(med.id) || [];
    const newQty = newItems.reduce((acc, i) => acc + i.quantity, 0);
    const delta = newQty - oldQty;

    // Replace lots tied to this purchase code
    const retainedLots = med.lots.filter((l) => l.purchaseCode !== original.code);
    const updatedLots: MedicineLot[] = [
      ...retainedLots,
      ...newItems.map((ni, idx) => ({
        id: `lot-upd-${Date.now()}-${idx}`,
        lotNumber: ni.lotNumber,
        expiryDate: ni.expiryDate,
        quantity: ni.quantity,
        purchasePrice: ni.purchasePrice,
        purchaseCode: updatedPurchase.code,
      })),
    ];

    const nextStock = Math.max(0, med.stock + delta);
    const latestPrice = newItems.length > 0 ? newItems[newItems.length - 1].purchasePrice : med.purchasePrice;

    if (delta !== 0) {
      newMovements.push({
        id: `kx-upd-${Date.now()}-${med.id}`,
        date: todayStr,
        timestamp: nowIso,
        medicineId: med.id,
        medicineName: med.name,
        type: 'AJUSTE_COMPRA',
        referenceCode: updatedPurchase.code,
        quantity: delta,
        balanceAfter: nextStock,
        note: `Auditoría/Edición de compra ${updatedPurchase.code}`,
        username,
      });
    }

    return {
      ...med,
      stock: nextStock,
      purchasePrice: round2(latestPrice),
      lots: updatedLots,
    };
  });

  const recomputedTotal = round2(updatedPurchase.items.reduce((acc, i) => acc + i.subtotal, 0));
  const savedPurchase: Purchase = {
    ...updatedPurchase,
    total: recomputedTotal,
    updatedAt: nowIso,
  };

  return {
    ...state,
    medicines: nextMedicines,
    purchases: state.purchases.map((p) => (p.id === savedPurchase.id ? savedPurchase : p)),
    kardexMovements: [...newMovements, ...state.kardexMovements],
  };
}

export interface KardexSummaryRow {
  medicineId: string;
  digemidCode: string;
  name: string;
  unitMeasure: UnitMeasure;
  initialInventory: number;
  entries: number;
  exits: number;
  currentBalance: number;
  stockLevel: StockLevel;
}

export function buildKardexSummary(state: BoticaState): KardexSummaryRow[] {
  const entriesByMed = new Map<string, number>();
  const exitsByMed = new Map<string, number>();

  for (const pur of state.purchases) {
    for (const item of pur.items) {
      entriesByMed.set(item.medicineId, (entriesByMed.get(item.medicineId) || 0) + item.quantity);
    }
  }

  for (const sale of state.sales) {
    if (sale.status === 'ANULADA') continue;
    for (const item of sale.items) {
      exitsByMed.set(item.medicineId, (exitsByMed.get(item.medicineId) || 0) + item.unitsDeducted);
    }
  }

  return state.medicines.map((med) => {
    const entries = entriesByMed.get(med.id) || 0;
    const exits = exitsByMed.get(med.id) || 0;
    return {
      medicineId: med.id,
      digemidCode: med.digemidCode,
      name: med.name,
      unitMeasure: med.unitMeasure,
      initialInventory: med.initialStock,
      entries,
      exits,
      currentBalance: med.stock,
      stockLevel: getStockLevel(med.stock),
    };
  });
}

export interface ProfitReportRow {
  medicineId: string;
  medicineName: string;
  unitsSold: number;
  unitPurchasePrice: number;
  totalInvestment: number;
  salesRevenue: number;
  netProfit: number;
  marginPercent: number;
}

export function buildProfitReport(
  sales: Sale[],
  medicines: Medicine[],
  startDate?: string,
  endDate?: string,
  searchQuery?: string
): {
  rows: ProfitReportRow[];
  grossRevenue: number;
  totalInvestment: number;
  totalNetProfit: number;
} {
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const agg = new Map<
    string,
    { medicineName: string; unitsSold: number; revenue: number; investment: number; unitPurchasePrice: number }
  >();

  for (const sale of sales) {
    if (sale.status === 'ANULADA') continue;
    if (startDate && sale.date < startDate) continue;
    if (endDate && sale.date > endDate) continue;

    for (const item of sale.items) {
      const med = medMap.get(item.medicineId);
      const unitCost = item.unitCost > 0 ? item.unitCost : med?.purchasePrice || 0;
      const existing = agg.get(item.medicineId) || {
        medicineName: item.medicineName,
        unitsSold: 0,
        revenue: 0,
        investment: 0,
        unitPurchasePrice: unitCost,
      };
      existing.unitsSold += item.unitsDeducted;
      existing.revenue = round2(existing.revenue + item.subtotal);
      existing.investment = round2(existing.investment + unitCost * item.unitsDeducted);
      agg.set(item.medicineId, existing);
    }
  }

  const q = (searchQuery || '').trim().toLowerCase();
  const rows: ProfitReportRow[] = [];

  for (const [medicineId, data] of agg.entries()) {
    if (q && !medicineId.toLowerCase().includes(q) && !data.medicineName.toLowerCase().includes(q)) {
      continue;
    }
    const netProfit = round2(data.revenue - data.investment);
    const marginPercent = data.revenue > 0 ? round2((netProfit / data.revenue) * 100) : 0;
    rows.push({
      medicineId,
      medicineName: data.medicineName,
      unitsSold: data.unitsSold,
      unitPurchasePrice: round2(data.unitPurchasePrice),
      totalInvestment: round2(data.investment),
      salesRevenue: round2(data.revenue),
      netProfit,
      marginPercent,
    });
  }

  rows.sort((a, b) => b.netProfit - a.netProfit);

  const grossRevenue = round2(rows.reduce((acc, r) => acc + r.salesRevenue, 0));
  const totalInvestment = round2(rows.reduce((acc, r) => acc + r.totalInvestment, 0));
  const totalNetProfit = round2(grossRevenue - totalInvestment);

  return { rows, grossRevenue, totalInvestment, totalNetProfit };
}

export interface AssetAuditRow {
  medicineId: string;
  name: string;
  stock: number;
  unitCost: number;
  investment: number;
  unitSalePrice: number;
  projectedRevenue: number;
  expectedProfit: number;
}

export function buildAssetAuditReport(medicines: Medicine[]): {
  rows: AssetAuditRow[];
  totalInvestedCapital: number;
  totalGrossProjection: number;
  totalExpectedProfit: number;
} {
  const rows: AssetAuditRow[] = medicines
    .filter((m) => m.active)
    .map((m) => {
      const investment = round2(m.stock * m.purchasePrice);
      const projectedRevenue = round2(m.stock * m.unitPrice);
      const expectedProfit = round2(projectedRevenue - investment);
      return {
        medicineId: m.id,
        name: m.name,
        stock: m.stock,
        unitCost: round2(m.purchasePrice),
        investment,
        unitSalePrice: round2(m.unitPrice),
        projectedRevenue,
        expectedProfit,
      };
    });

  const totalInvestedCapital = round2(rows.reduce((acc, r) => acc + r.investment, 0));
  const totalGrossProjection = round2(rows.reduce((acc, r) => acc + r.projectedRevenue, 0));
  const totalExpectedProfit = round2(totalGrossProjection - totalInvestedCapital);

  return {
    rows,
    totalInvestedCapital,
    totalGrossProjection,
    totalExpectedProfit,
  };
}

export function parseMedicinesCSV(csvText: string, startMedNumber: number): Medicine[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const result: Medicine[] = [];
  let nextNum = startMedNumber;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 4 || !cols[0]) continue;

    // Columns: Nombre,DIGEMID,CodigoBarras,Laboratorio,AccionTerapeutica,Stock,UM,PrecioCompra,PrecioUnidad,PrecioBlister,UnidBlister,PrecioCaja,UnidCaja,Descuento,Lote,Vencimiento
    const name = cols[0];
    const digemidCode = cols[1] || `DG-${10000 + nextNum}`;
    const barcode = cols[2] || `775000${nextNum}`;
    const laboratory = cols[3] || 'Genfar';
    const description = cols[4] || 'Uso general';
    const stock = Math.max(0, Number(cols[5]) || 0);
    const rawUm = (cols[6] || 'UNIDAD').toUpperCase();
    const unitMeasure: UnitMeasure = (UNIT_MEASURES as readonly string[]).includes(rawUm)
      ? (rawUm as UnitMeasure)
      : 'UNIDAD';
    const purchasePrice = Math.max(0, Number(cols[7]) || 0);
    const unitPrice = Math.max(0, Number(cols[8]) || round2(purchasePrice * 1.4));
    const unitsPerBlister = Math.max(1, Number(cols[10]) || 10);
    const blisterPrice = Math.max(0, Number(cols[9]) || round2(unitPrice * unitsPerBlister * 0.95));
    const unitsPerBox = Math.max(1, Number(cols[12]) || 100);
    const boxPrice = Math.max(0, Number(cols[11]) || round2(unitPrice * unitsPerBox * 0.85));
    const discountPercent = Math.min(100, Math.max(0, Number(cols[13]) || 0));
    const lotNumber = cols[14] || `L-${nextNum}`;
    const expiryDate = cols[15] || addDaysISO(formatDateISO(), 365);

    const id = formatMedicineId(nextNum++);
    result.push({
      id,
      digemidCode,
      barcode,
      name,
      laboratory,
      description,
      initialStock: stock,
      stock,
      unitMeasure,
      active: true,
      imageUrl: '',
      purchasePrice: round2(purchasePrice),
      unitPrice: round2(unitPrice),
      blisterPrice: round2(blisterPrice),
      unitsPerBlister,
      boxPrice: round2(boxPrice),
      unitsPerBox,
      discountPercent,
      lots: [
        {
          id: `lot-csv-${id}`,
          lotNumber,
          expiryDate,
          quantity: stock,
          purchasePrice: round2(purchasePrice),
        },
      ],
    });
  }

  return result;
}

export function toCSVString(headers: string[], rows: (string | number)[][]): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
