import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState } from '../data/seedData';
import {
  applyPurchaseToState,
  applySaleToState,
  buildAssetAuditReport,
  buildKardexSummary,
  buildProfitReport,
  calculateChange,
  computeModalityPricing,
  getExpiringLots,
  getStockLevel,
  parseMedicinesCSV,
  updatePurchaseInState,
  voidSaleInState,
} from './pharmacyLogic';

test('computeModalityPricing calculates Unidad, Blíster, Caja and discount correctly', () => {
  const state = createSeedState();
  const paracetamol = state.medicines.find((m) => m.id === 'M001394')!;

  const unitRes = computeModalityPricing(paracetamol, 'UNIDAD', 4, 0);
  assert.equal(unitRes.unitPrice, 0.5);
  assert.equal(unitRes.unitsToDeduct, 4);
  assert.equal(unitRes.subtotal, 2.0);

  const blisterRes = computeModalityPricing(paracetamol, 'BLISTER', 2, 10);
  assert.equal(blisterRes.unitPrice, 4.5);
  assert.equal(blisterRes.unitsToDeduct, 20);
  assert.equal(blisterRes.subtotal, 8.1);

  const boxRes = computeModalityPricing(paracetamol, 'CAJA', 1, 0);
  assert.equal(boxRes.unitPrice, 40.0);
  assert.equal(boxRes.unitsToDeduct, 100);
  assert.equal(boxRes.subtotal, 40.0);
});

test('calculateChange computes vuelto accurately without negative values', () => {
  assert.equal(calculateChange(43.5, 50), 6.5);
  assert.equal(calculateChange(43.5, 43.5), 0);
  assert.equal(calculateChange(43.5, 20), 0);
});

test('getExpiringLots identifies expired and <=90 day lots ordered by urgency', () => {
  const state = createSeedState();
  const alerts = getExpiringLots(state.medicines, 90);
  assert.ok(alerts.length >= 5);
  assert.equal(alerts[0].status, 'VENCIDO');
  assert.equal(alerts[0].label, '¡VENCIDO!');
  assert.ok(alerts.some((a) => a.status === 'CRITICO' || a.status === 'PROXIMO'));
});

test('getStockLevel classifies Crítico, Reserva, and Óptimo thresholds', () => {
  assert.equal(getStockLevel(0), 'CRITICO');
  assert.equal(getStockLevel(5), 'CRITICO');
  assert.equal(getStockLevel(6), 'RESERVA');
  assert.equal(getStockLevel(10), 'RESERVA');
  assert.equal(getStockLevel(11), 'OPTIMO');
  assert.equal(getStockLevel(31), 'OPTIMO');
});

test('applySaleToState and voidSaleInState update stock, correlative, and Kardex cleanly', () => {
  const state = createSeedState();
  const medBefore = state.medicines.find((m) => m.id === 'M001394')!;
  const stockBefore = medBefore.stock;

  const { nextState, createdSale } = applySaleToState(state, {
    receiptType: 'BOLETA',
    date: '2026-11-28',
    paymentMethod: 'EFECTIVO',
    clientDoc: '45891234',
    clientName: 'MARÍA ELENA TORRES QUISPE',
    comment: '',
    items: [
      {
        id: 'item-1',
        medicineId: medBefore.id,
        medicineName: medBefore.name,
        modality: 'BLISTER',
        unitMeasureLabel: 'BLISTER (10u)',
        quantity: 2,
        unitsDeducted: 20,
        discountPercent: 0,
        unitPrice: 4.5,
        unitCost: medBefore.purchasePrice,
        subtotal: 9.0,
      },
    ],
    amountPaid: 20.0,
    userId: 'usr-admin',
    username: 'ADMIN',
  });

  assert.equal(createdSale.correlative, 'B5827');
  assert.equal(createdSale.change, 11.0);
  assert.equal(nextState.config.nextBoletaNumber, 5828);
  const medAfterSale = nextState.medicines.find((m) => m.id === 'M001394')!;
  assert.equal(medAfterSale.stock, stockBefore - 20);
  assert.equal(nextState.kardexMovements[0].type, 'SALIDA');
  assert.equal(nextState.kardexMovements[0].quantity, -20);

  const { nextState: stateAfterVoid, voidedSale } = voidSaleInState(nextState, 'B5827', 'ADMIN', 'Error de digitación');
  assert.ok(voidedSale);
  assert.equal(voidedSale.status, 'ANULADA');
  const medAfterVoid = stateAfterVoid.medicines.find((m) => m.id === 'M001394')!;
  assert.equal(medAfterVoid.stock, stockBefore);
  assert.equal(stateAfterVoid.kardexMovements[0].type, 'AJUSTE_ANULACION');
});

test('applyPurchaseToState and updatePurchaseInState adjust stock and lot data', () => {
  const state = createSeedState();
  const med = state.medicines.find((m) => m.id === 'M001397')!;
  const stockBefore = med.stock;

  const { nextState, createdPurchase } = applyPurchaseToState(state, {
    supplierId: 'sup-1',
    supplierRuc: '20100047218',
    supplierName: 'QUÍMICA SUIZA S.A.',
    receiptType: 'FACTURA',
    receiptNumber: 'F002-99100',
    date: '2026-11-28',
    items: [
      {
        id: 'pi-new',
        medicineId: med.id,
        medicineName: med.name,
        lotNumber: 'IBU-999',
        expiryDate: '2028-05-01',
        quantity: 40,
        purchasePrice: 0.3,
        subtotal: 12.0,
      },
    ],
    userId: 'usr-admin',
    username: 'ADMIN',
  });

  assert.equal(createdPurchase.code, 'C00006');
  assert.equal(nextState.medicines.find((m) => m.id === med.id)!.stock, stockBefore + 40);
  assert.equal(nextState.medicines.find((m) => m.id === med.id)!.purchasePrice, 0.3);

  const editedPurchase = {
    ...createdPurchase,
    items: createdPurchase.items.map((it) => ({ ...it, quantity: 25, subtotal: 7.5 })),
  };
  const auditedState = updatePurchaseInState(nextState, editedPurchase, 'ADMIN');
  assert.equal(auditedState.medicines.find((m) => m.id === med.id)!.stock, stockBefore + 25);
});

test('buildProfitReport, buildAssetAuditReport, and buildKardexSummary compute financial totals', () => {
  const state = createSeedState();
  const profit = buildProfitReport(state.sales, state.medicines);
  assert.ok(profit.grossRevenue > 0);
  assert.ok(profit.totalNetProfit > 0);
  assert.equal(profit.totalNetProfit, Math.round((profit.grossRevenue - profit.totalInvestment) * 100) / 100);

  const audit = buildAssetAuditReport(state.medicines);
  assert.ok(audit.totalInvestedCapital > 0);
  assert.ok(audit.totalGrossProjection > audit.totalInvestedCapital);
  assert.equal(
    audit.totalExpectedProfit,
    Math.round((audit.totalGrossProjection - audit.totalInvestedCapital) * 100) / 100
  );

  const kardex = buildKardexSummary(state);
  assert.equal(kardex.length, state.medicines.length);
});

test('parseMedicinesCSV imports medicine rows cleanly', () => {
  const csv = [
    'Nombre,DIGEMID,CodigoBarras,Laboratorio,AccionTerapeutica,Stock,UM,PrecioCompra,PrecioUnidad,PrecioBlister,UnidBlister,PrecioCaja,UnidCaja,Descuento,Lote,Vencimiento',
    'Loratadina 10mg,DG-99001,7750009901,Genfar,Antialérgico,50,UNIDAD,0.20,0.60,5.50,10,48.00,100,0,LOR-10,2027-10-15',
  ].join('\n');

  const meds = parseMedicinesCSV(csv, 1406);
  assert.equal(meds.length, 1);
  assert.equal(meds[0].id, 'M001406');
  assert.equal(meds[0].name, 'Loratadina 10mg');
  assert.equal(meds[0].stock, 50);
  assert.equal(meds[0].lots[0].lotNumber, 'LOR-10');
});
