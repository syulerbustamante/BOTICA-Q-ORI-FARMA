import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ClipboardList,
  Download,
  Package,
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
  getPrimaryLotSummary,
  round2,
  StockLevel,
  toCSVString,
} from '../utils/pharmacyLogic';

interface KardexModuleProps {
  state: BoticaState;
}

const STOCK_FILTERS = [
  { value: 'ALL', label: 'Todos', range: 'Catálogo completo', tone: 'border-slate-200 bg-slate-50 text-slate-800' },
  { value: 'CRITICO', label: 'Crítico', range: '0–5 unidades', tone: 'border-red-200 bg-red-50 text-red-800' },
  { value: 'RESERVA', label: 'Reserva', range: '6–10 unidades', tone: 'border-amber-200 bg-amber-50 text-amber-900' },
  { value: 'OPTIMO', label: 'Óptimo', range: '11 unidades o más', tone: 'border-emerald-200 bg-emerald-50 text-emerald-900' },
] as const;

const medicineNameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export const KardexModule: React.FC<KardexModuleProps> = ({ state }) => {
  const [activeTab, setActiveTab] = useState<'STOCK' | 'EXPIRING'>('STOCK');
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | StockLevel>('ALL');
  const [sortOrder, setSortOrder] = useState('default');
  const [selectedMedHistoryId, setSelectedMedHistoryId] = useState<string | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);

  const summaryRows = useMemo(() => buildKardexSummary(state), [state]);
  const stockCounts = { ALL: summaryRows.length, CRITICO: 0, RESERVA: 0, OPTIMO: 0 };
  for (const row of summaryRows) stockCounts[row.stockLevel]++;
  const expiringRows = useMemo(
    () => getExpiringLots(state.medicines, state.config.expiryAlertDays, formatDateISO()),
    [state.medicines, state.config.expiryAlertDays]
  );

  const expiryByMedicine = useMemo(() => {
    if (!sortOrder.startsWith('date-')) return new Map<string, string>();
    return new Map(state.medicines.map((med) => [med.id, getPrimaryLotSummary(med).expiryDate]));
  }, [state.medicines, sortOrder]);

  const filteredStockRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = summaryRows.filter((row) => {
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
    if (sortOrder === 'default') return rows;

    const direction = sortOrder.endsWith('-desc') ? -1 : 1;
    return rows.sort((a, b) => {
      const byName = medicineNameOrder.compare(a.name, b.name);
      if (sortOrder.startsWith('name-')) return byName * direction;
      const aDate = expiryByMedicine.get(a.medicineId) ?? '-';
      const bDate = expiryByMedicine.get(b.medicineId) ?? '-';
      if (aDate === '-') return bDate === '-' ? byName : 1;
      if (bDate === '-') return -1;
      return aDate.localeCompare(bDate) * direction || byName;
    });
  }, [summaryRows, searchQuery, stockFilter, sortOrder, expiryByMedicine]);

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
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
      <header className="no-print flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#82345d,transparent_70%)] p-5 text-white shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10">
            <Package aria-hidden="true" className="size-5 text-pink-100" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Control de Stock</h1>
            <p className="mt-0.5 text-sm text-pink-100">Inventario, reposición y vencimientos</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-4 text-xs font-semibold text-white ring-1 ring-inset ring-white/30 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOrderModal(true)}
            className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-pink-900 hover:bg-pink-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Generar Orden de Compra</span>
          </button>
        </div>
      </header>

      {/* Tabs & Filters */}
      <section className="no-print space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('STOCK')}
              aria-pressed={activeTab === 'STOCK'}
              className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-bold transition-colors ${
                activeTab === 'STOCK' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Inventario</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('EXPIRING')}
              aria-pressed={activeTab === 'EXPIRING'}
              className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-bold transition-colors ${
                activeTab === 'EXPIRING' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Vencimientos ({expiringRows.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Buscar en inventario"
              placeholder={activeTab === 'STOCK' ? 'Buscar por código o nombre…' : 'Buscar por código, nombre o lote…'}
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-pink-600"
            />
          </div>
        </div>

        {activeTab === 'STOCK' && (
          <div role="group" aria-label="Filtrar por nivel de stock" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {STOCK_FILTERS.map(({ value, label, range, tone }) => (
              <button
                key={value}
                type="button"
                onClick={() => setStockFilter(value)}
                aria-pressed={stockFilter === value}
                className={`cursor-pointer rounded-2xl border p-3 text-left transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-700 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-current ${tone}`}
              >
                <span className="block text-xs font-semibold">{label}</span>
                <span className="block text-2xl font-bold tabular-nums">{stockCounts[value]}</span>
                <span className="block text-xs">{range}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Main Kardex Table */}
      {activeTab === 'STOCK' ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Código DIGEMID</th>
                  <th className="py-3 px-4">
                    <label className="relative inline-flex items-center gap-2 rounded focus-within:ring-2 focus-within:ring-slate-500">
                      Medicamento
                      <span className="rounded-md border border-slate-300 bg-white p-0.5 text-slate-700">
                        <ChevronDown aria-hidden="true" className="size-4" />
                      </span>
                      <select
                        aria-label="Ordenar medicamentos en Control de Stock"
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        value={sortOrder}
                        onChange={(event) => setSortOrder(event.target.value)}
                      >
                        <option value="default">Orden original</option>
                        <option value="name-asc">Medicamento de A a Z</option>
                        <option value="name-desc">Medicamento de Z a A</option>
                        <option value="date-asc">Vencimiento más antiguo primero</option>
                        <option value="date-desc">Vencimiento más lejano primero</option>
                      </select>
                    </label>
                  </th>
                  <th className="py-3 px-4">U.M.</th>
                  <th className="py-3 px-4 text-right">Inventario Inicial</th>
                  <th className="py-3 px-4 text-right">Entradas (Compras)</th>
                  <th className="py-3 px-4 text-right">Salidas (Ventas)</th>
                  <th className="py-3 px-4 text-right">Saldo Actual</th>
                  <th className="py-3 px-4">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredStockRows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-600">
                      <Package aria-hidden="true" className="mx-auto mb-3 size-8 text-slate-400" />
                      {summaryRows.length === 0 ? 'Todavía no hay medicamentos registrados.' : 'No hay medicamentos que coincidan con los filtros.'}
                    </td>
                  </tr>
                )}
                {filteredStockRows.map((row) => {
                  const expiryDate = expiryByMedicine.get(row.medicineId);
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
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedMedHistoryId(row.medicineId);
                          }}
                          aria-label={`Ver movimientos de ${row.name}`}
                          className="cursor-pointer text-left text-pink-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-700"
                        >
                          {row.name}
                        </button>
                        {expiryDate && (
                          <div className="text-[11px] text-slate-600">
                            {expiryDate === '-' ? 'Sin lote con stock' : `Vencimiento: ${expiryDate}`}
                          </div>
                        )}
                      </td>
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
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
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
                {filteredExpiringRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-600">
                      {expiringRows.length === 0 ? 'No hay lotes vencidos ni próximos a vencer.' : 'No hay lotes que coincidan con la búsqueda.'}
                    </td>
                  </tr>
                )}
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
