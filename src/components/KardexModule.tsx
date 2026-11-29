import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Download,
  Printer,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BoticaState } from '../types';
import {
  buildKardexSummary,
  formatDateISO,
  formatPEN,
  getExpiringLots,
  round2,
  StockLevel,
  toCSVString,
} from '../utils/pharmacyLogic';

interface KardexModuleProps {
  state: BoticaState;
}

export const KardexModule: React.FC<KardexModuleProps> = ({ state }) => {
  const [activeTab, setActiveTab] = useState<'STOCK' | 'EXPIRING'>('STOCK');
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | StockLevel>('ALL');
  const [selectedMedHistoryId, setSelectedMedHistoryId] = useState<string | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);

  const summaryRows = useMemo(() => buildKardexSummary(state), [state]);
  const expiringRows = useMemo(
    () => getExpiringLots(state.medicines, state.config.expiryAlertDays, formatDateISO()),
    [state.medicines, state.config.expiryAlertDays]
  );

  const filteredStockRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaryRows.filter((row) => {
      if (stockFilter !== 'ALL' && row.stockLevel !== stockFilter) return false;
      if (
        q &&
        !row.medicineId.toLowerCase().includes(q) &&
        !row.name.toLowerCase().includes(q) &&
        !row.digemidCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [summaryRows, searchQuery, stockFilter]);

  const filteredExpiringRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return expiringRows;
    return expiringRows.filter(
      (r) =>
        r.medicineId.toLowerCase().includes(q) ||
        r.medicineName.toLowerCase().includes(q) ||
        r.lotNumber.toLowerCase().includes(q)
    );
  }, [expiringRows, searchQuery]);

  const reorderCandidates = useMemo(() => {
    const medMap = new Map(state.medicines.map((m) => [m.id, m]));
    return summaryRows
      .filter((r) => r.stockLevel === 'CRITICO' || r.stockLevel === 'RESERVA')
      .map((r) => {
        const med = medMap.get(r.medicineId);
        const suggestedQty = Math.max(20, 60 - r.currentBalance);
        const cost = med?.purchasePrice || 0;
        return {
          ...r,
          suggestedQty,
          unitCost: cost,
          estimatedCost: round2(suggestedQty * cost),
        };
      });
  }, [summaryRows, state.medicines]);

  const [orderQuantities, setOrderQuantities] = useState<Record<string, number>>({});
  const [orderSupplierId, setOrderSupplierId] = useState(state.suppliers[0]?.id || '');

  const medMovements = useMemo(() => {
    if (!selectedMedHistoryId) return [];
    return state.kardexMovements.filter((m) => m.medicineId === selectedMedHistoryId);
  }, [state.kardexMovements, selectedMedHistoryId]);

  const handleExportOrderCSV = () => {
    const headers = ['Codigo', 'DIGEMID', 'Medicamento', 'SaldoActual', 'Estado', 'CantidadPedir', 'CostoUnit', 'Subtotal'];
    const rows = reorderCandidates.map((item) => {
      const q = orderQuantities[item.medicineId] ?? item.suggestedQty;
      return [
        item.medicineId,
        item.digemidCode,
        item.name,
        item.currentBalance,
        item.stockLevel,
        q,
        item.unitCost.toFixed(2),
        round2(q * item.unitCost).toFixed(2),
      ];
    });
    const csv = toCSVString(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orden_compra_${formatDateISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kardex y Control de Stock</h1>
          <p className="text-xs text-slate-500">
            Control valorizado de entradas, salidas, niveles de reposición y lotes por vencer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOrderModal(true)}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Generar Orden de Compra</span>
          </button>
        </div>
      </div>

      {/* Tabs & Filters */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('STOCK')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'STOCK' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>STOCK</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('EXPIRING')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'EXPIRING' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>MEDICAMENTOS POR VENCER ({expiringRows.length})</span>
            </button>
          </div>

          <div className="relative flex-1 min-w-[240px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código o nombre..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
        </div>

        {activeTab === 'STOCK' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">Filtrar estado de stock:</span>
            <button
              type="button"
              onClick={() => setStockFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                stockFilter === 'ALL'
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              Todos ({summaryRows.length})
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('CRITICO')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                stockFilter === 'CRITICO'
                  ? 'bg-red-600 border-red-600 text-white'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              Crítico (0 - 10)
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('RESERVA')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                stockFilter === 'RESERVA'
                  ? 'bg-amber-600 border-amber-600 text-white'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              Reserva (11 - 30)
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('OPTIMO')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                stockFilter === 'OPTIMO'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              Óptimo (&gt; 30)
            </button>
          </div>
        )}
      </section>

      {/* Main Kardex Table */}
      {activeTab === 'STOCK' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Código DIGEMID</th>
                  <th className="py-3 px-4">Medicamento</th>
                  <th className="py-3 px-4">U.M.</th>
                  <th className="py-3 px-4 text-right">Inventario Inicial</th>
                  <th className="py-3 px-4 text-right">Entradas (Compras)</th>
                  <th className="py-3 px-4 text-right">Salidas (Ventas)</th>
                  <th className="py-3 px-4 text-right">Saldo Actual</th>
                  <th className="py-3 px-4">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredStockRows.map((row) => {
                  const badge =
                    row.stockLevel === 'CRITICO'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : row.stockLevel === 'RESERVA'
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700';

                  const label =
                    row.stockLevel === 'CRITICO'
                      ? 'Crítico'
                      : row.stockLevel === 'RESERVA'
                      ? 'Reserva'
                      : 'Óptimo';

                  return (
                    <tr
                      key={row.medicineId}
                      onClick={() => setSelectedMedHistoryId(row.medicineId)}
                      className="hover:bg-slate-50 cursor-pointer"
                      title="Clic para ver historial de movimientos"
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">
                        {row.medicineId}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{row.digemidCode}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.unitMeasure}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.initialInventory}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        +{row.entries}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 font-semibold">
                        -{row.exits}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {row.currentBalance}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${badge}`}>
                          {label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Código DIGEMID</th>
                  <th className="py-3 px-4">Medicamento</th>
                  <th className="py-3 px-4">Lote</th>
                  <th className="py-3 px-4">Vencimiento</th>
                  <th className="py-3 px-4 text-right">Cantidad Lote</th>
                  <th className="py-3 px-4">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredExpiringRows.map((row) => (
                  <tr key={`${row.medicineId}-${row.lotId}`} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono">{row.medicineId}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{row.digemidCode}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.medicineName}</td>
                    <td className="py-2.5 px-4 font-mono">{row.lotNumber}</td>
                    <td className="py-2.5 px-4 font-mono">{row.expiryDate}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                      {row.quantity}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded border text-[11px] font-semibold ${
                          row.status === 'VENCIDO'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {row.label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal: Kardex Movement History per Medicine */}
      {selectedMedHistoryId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="med-history-title"
        >
          <div className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 id="med-history-title" className="text-base font-bold text-slate-900">
                Movimientos Kardex · {selectedMedHistoryId}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedMedHistoryId(null)}
                aria-label="Cerrar historial"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Referencia</th>
                    <th className="py-2.5 px-3 text-right">Cantidad</th>
                    <th className="py-2.5 px-3 text-right">Saldo</th>
                    <th className="py-2.5 px-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {medMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Sin movimientos registrados aún en esta sesión para este producto.
                      </td>
                    </tr>
                  ) : (
                    medMovements.map((mv) => (
                      <tr key={mv.id}>
                        <td className="py-2 px-3 font-mono">{mv.date}</td>
                        <td className="py-2 px-3 font-semibold">{mv.type}</td>
                        <td className="py-2 px-3 font-mono">{mv.referenceCode}</td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold tabular-nums ${
                            mv.quantity >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{mv.balanceAfter}</td>
                        <td className="py-2 px-3 text-slate-600">{mv.note}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Generar Orden de Compra */}
      {showOrderModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="po-modal-title"
        >
          <div className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between no-print">
              <div>
                <h2 id="po-modal-title" className="text-lg font-bold text-slate-900">
                  Orden de Compra Automática (Productos en Estado Crítico y Reserva)
                </h2>
                <p className="text-xs text-slate-500">
                  Productos con existencia ≤ 30 unidades listos para reposición.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                aria-label="Cerrar orden de compra"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="po-supplier" className="text-xs font-semibold text-slate-700">
                Proveedor Destino:
              </label>
              <select
                id="po-supplier"
                value={orderSupplierId}
                onChange={(e) => setOrderSupplierId(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ruc} — {s.businessName}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-auto flex-1 border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Medicamento</th>
                    <th className="py-2.5 px-3 text-right">Stock Actual</th>
                    <th className="py-2.5 px-3">Estado</th>
                    <th className="py-2.5 px-3 text-right">Cant. a Pedir</th>
                    <th className="py-2.5 px-3 text-right">Costo Est. Unit.</th>
                    <th className="py-2.5 px-3 text-right">Subtotal Est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reorderCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-emerald-700">
                        Todos los productos están en estado Óptimo (&gt;30 unidades).
                      </td>
                    </tr>
                  ) : (
                    reorderCandidates.map((item) => {
                      const q = orderQuantities[item.medicineId] ?? item.suggestedQty;
                      return (
                        <tr key={item.medicineId}>
                          <td className="py-2 px-3 font-mono">{item.medicineId}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{item.name}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                            {item.currentBalance}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                item.stockLevel === 'CRITICO'
                                  ? 'bg-red-50 border-red-200 text-red-700'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }`}
                            >
                              {item.stockLevel === 'CRITICO' ? 'Crítico' : 'Reserva'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="1"
                              value={q}
                              onChange={(e) =>
                                setOrderQuantities((prev) => ({
                                  ...prev,
                                  [item.medicineId]: Math.max(1, Number(e.target.value) || 1),
                                }))
                              }
                              className="w-20 h-8 px-2 rounded border border-slate-300 text-right font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatPEN(item.unitCost)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                            {formatPEN(q * item.unitCost)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 no-print">
              <div className="text-sm font-bold text-slate-900">
                Total Estimado Pedido:{' '}
                <span className="font-mono text-pink-800 tabular-nums">
                  {formatPEN(
                    reorderCandidates.reduce((acc, item) => {
                      const q = orderQuantities[item.medicineId] ?? item.suggestedQty;
                      return acc + q * item.unitCost;
                    }, 0)
                  )}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleExportOrderCSV}
                  className="px-4 py-2 rounded-lg border border-pink-300 bg-pink-50 hover:bg-pink-100 text-pink-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Pedido</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
