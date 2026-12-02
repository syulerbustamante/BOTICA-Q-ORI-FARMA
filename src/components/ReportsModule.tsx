import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  FileSpreadsheet,
  Layers,
  Search,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { BoticaState, ModuleKey, Sale } from '../types';
import {
  addDaysISO,
  buildAssetAuditReport,
  buildProfitReport,
  formatDateISO,
  formatPEN,
  round2,
} from '../utils/pharmacyLogic';

interface ReportsModuleProps {
  state: BoticaState;
  mode: Extract<
    ModuleKey,
    | 'reporte_compras'
    | 'reporte_cajas'
    | 'reporte_ventas'
    | 'reporte_ventas_usuario'
    | 'reporte_utilidad'
  >;
  onChangeMode: (mode: ReportsModuleProps['mode']) => void;
}

export const ReportsModule: React.FC<ReportsModuleProps> = ({ state, mode, onChangeMode }) => {
  const today = formatDateISO();
  const [startDate, setStartDate] = useState(() => addDaysISO(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedUsername, setExpandedUsername] = useState<string | null>(null);
  const expandedUserRow = useRef<HTMLTableRowElement>(null);
  const expandedDetailRow = useRef<HTMLTableRowElement>(null);
  const detailId = useId();
  const [profitSubTab, setProfitSubTab] = useState<'utilidad' | 'activos'>('utilidad');
  const isInventoryReport = mode === 'reporte_utilidad' && profitSubTab === 'activos';
  const searchPlaceholder = {
    reporte_utilidad: 'Nombre o código del medicamento…',
    reporte_ventas: 'Comprobante, cliente o vendedor…',
    reporte_compras: 'Código, proveedor o comprobante…',
    reporte_ventas_usuario: '',
    reporte_cajas: '',
  }[mode];

  // 1. Reporte de Utilidad
  const profitData = useMemo(
    () => buildProfitReport(state.sales, state.medicines, startDate, endDate, searchQuery),
    [state.sales, state.medicines, startDate, endDate, searchQuery]
  );

  // 2. Auditoría de Activos
  const assetData = useMemo(() => buildAssetAuditReport(state.medicines), [state.medicines]);

  // 3. Reporte de Ventas
  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.sales.filter((s) => {
      if (startDate && s.date < startDate) return false;
      if (endDate && s.date > endDate) return false;
      if (
        q &&
        !s.correlative.toLowerCase().includes(q) &&
        !s.clientName.toLowerCase().includes(q) &&
        !s.username.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.sales, startDate, endDate, searchQuery]);

  // 4. Reporte de Compras
  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.purchases.filter((p) => {
      if (startDate && p.date < startDate) return false;
      if (endDate && p.date > endDate) return false;
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !p.supplierName.toLowerCase().includes(q) &&
        !p.receiptNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.purchases, startDate, endDate, searchQuery]);

  // 5. Reporte Ventas por Usuario
  const userSalesRows = useMemo(() => {
    const map = new Map<string, { username: string; sales: Sale[]; total: number }>();
    for (const s of state.sales) {
      if (s.status === 'ANULADA') continue;
      if (startDate && s.date < startDate) continue;
      if (endDate && s.date > endDate) continue;
      const cur = map.get(s.username) || { username: s.username, sales: [], total: 0 };
      cur.sales.push(s);
      cur.total = round2(cur.total + s.total);
      map.set(s.username, cur);
    }
    return Array.from(map.values()).map((r) => ({
      ...r,
      avgTicket: round2(r.total / r.sales.length),
    }));
  }, [state.sales, startDate, endDate]);

  useEffect(() => {
    if (mode !== 'reporte_ventas_usuario' || expandedUsername === null) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (expandedUserRow.current?.contains(target) || expandedDetailRow.current?.contains(target)) return;
      setExpandedUsername(null);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpandedUsername(null);
    };
    document.addEventListener('click', handleOutsideClick, true);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('click', handleOutsideClick, true);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [mode, expandedUsername]);

  // 6. Reporte de Cajas
  const cashReportData = useMemo(() => {
    const validSales = state.sales.filter(
      (s) => s.status === 'COMPLETADA' && (!startDate || s.date >= startDate) && (!endDate || s.date <= endDate)
    );
    const expenses = state.expenses.filter(
      (ex) => (!startDate || ex.date >= startDate) && (!endDate || ex.date <= endDate)
    );
    const income = round2(validSales.reduce((acc, s) => acc + s.total, 0));
    const outflow = round2(expenses.reduce((acc, e) => acc + e.amount, 0));
    const netBalance = round2(income - outflow);
    return { validSales, expenses, income, outflow, netBalance };
  }, [state.sales, state.expenses, startDate, endDate]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
      {/* Header & Navigation Tabs across Report Modules */}
      <header className="no-print rounded-3xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#82345d,transparent_70%)] p-5 text-white shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10">
            <BarChart3 aria-hidden="true" className="size-5 text-pink-100" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Reportes financieros</h1>
            <p className="mt-0.5 text-sm text-pink-100">Ventas, compras, inventario y caja</p>
          </div>
        </div>
      </header>

      {/* Report Switcher */}
      <div role="group" aria-label="Tipo de reporte" className="no-print flex flex-wrap gap-1 rounded-3xl border border-slate-200 bg-white p-1.5 shadow-sm sm:w-fit sm:rounded-full">
        {(
          [
            { key: 'reporte_utilidad', label: 'Utilidad e inventario', icon: TrendingUp },
            { key: 'reporte_ventas', label: 'Ventas', icon: BarChart3 },
            { key: 'reporte_compras', label: 'Compras', icon: FileSpreadsheet },
            { key: 'reporte_ventas_usuario', label: 'Por vendedor', icon: UserCheck },
            { key: 'reporte_cajas', label: 'Caja', icon: Wallet },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeMode(tab.key)}
              aria-pressed={mode === tab.key}
              className={`flex min-h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-pink-700 ${
                mode === tab.key ? 'bg-pink-100 text-pink-900' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <section aria-label="Opciones del reporte" className="no-print flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        {!isInventoryReport && (
          <div className="flex max-w-full flex-wrap items-end gap-3">
            <div>
              <label htmlFor="rep-start" className="block text-xs font-medium text-slate-600 mb-1">
                Desde
              </label>
              <input
                id="rep-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="rep-end" className="block text-xs font-medium text-slate-600 mb-1">
                Hasta
              </label>
              <input
                id="rep-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>
            {searchPlaceholder && (
              <div className="w-full sm:w-64">
                <label htmlFor="rep-search" className="block text-xs font-medium text-slate-600 mb-1">
                  Buscar
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="rep-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {mode === 'reporte_utilidad' && (
          <div role="group" aria-label="Utilidad e inventario" className="inline-flex rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setProfitSubTab('utilidad')}
              aria-pressed={profitSubTab === 'utilidad'}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-semibold ${
                profitSubTab === 'utilidad' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Utilidad
            </button>
            <button
              type="button"
              onClick={() => setProfitSubTab('activos')}
              aria-pressed={profitSubTab === 'activos'}
              className={`flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
                profitSubTab === 'activos' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Valor del inventario</span>
            </button>
          </div>
        )}
      </section>

      {/* Content Views */}
      {mode === 'reporte_utilidad' && profitSubTab === 'utilidad' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs font-medium text-slate-500">Ingresos por ventas</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {formatPEN(profitData.grossRevenue)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs font-medium text-slate-500">Costo de lo vendido</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-700 mt-1">
                {formatPEN(profitData.totalInvestment)}
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
              <span className="text-xs font-semibold text-emerald-800">Utilidad de las ventas</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(profitData.totalNetProfit)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Medicamento</th>
                    <th className="py-3 px-4 text-right">Cant. Vendida</th>
                    <th className="py-3 px-4 text-right">P. Compra Unit.</th>
                    <th className="py-3 px-4 text-right">Costo total</th>
                    <th className="py-3 px-4 text-right">Ingresos por ventas</th>
                    <th className="py-3 px-4 text-right">Utilidad</th>
                    <th className="py-3 px-4 text-right">Margen %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {profitData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Sin ventas completadas en el rango de fechas seleccionado.
                      </td>
                    </tr>
                  ) : (
                    profitData.rows.map((row) => (
                      <tr key={row.medicineId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono">{row.medicineId}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{row.medicineName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.unitsSold}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatPEN(row.unitPurchasePrice)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatPEN(row.totalInvestment)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatPEN(row.salesRevenue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {formatPEN(row.netProfit)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-pink-700 font-semibold">
                          {row.marginPercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>


        </div>
      )}

      {mode === 'reporte_utilidad' && profitSubTab === 'activos' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Producto</th>
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Costo Unitario</th>
                    <th className="py-3 px-4 text-right">Inversión</th>
                    <th className="py-3 px-4 text-right">Precio Venta</th>
                    <th className="py-3 px-4 text-right">Proyección</th>
                    <th className="py-3 px-4 text-right">Utilidad Esperada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {assetData.rows.map((row) => (
                    <tr key={row.medicineId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono">{row.medicineId}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.stock}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPEN(row.unitCost)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatPEN(row.investment)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPEN(row.unitSalePrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-pink-800">
                        {formatPEN(row.projectedRevenue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {formatPEN(row.expectedProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs font-medium text-slate-500">Capital Invertido</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {formatPEN(assetData.totalInvestedCapital)}
              </p>
            </div>
            <div className="bg-pink-50 border border-pink-200 rounded-2xl p-5">
              <span className="text-xs font-semibold text-pink-800">Proyección Bruta</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-pink-900 mt-1">
                {formatPEN(assetData.totalGrossProjection)}
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
              <span className="text-xs font-semibold text-emerald-800">Ganancia Esperada</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(assetData.totalExpectedProfit)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'reporte_ventas' && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Correlativo</th>
                  <th className="py-3 px-4">Comprobante</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Forma Pago</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{s.correlative}</td>
                    <td className="py-2.5 px-4">{s.receiptType}</td>
                    <td className="py-2.5 px-4 font-mono">{s.date}</td>
                    <td className="py-2.5 px-4 font-medium">{s.clientName}</td>
                    <td className="py-2.5 px-4">{s.paymentMethod}</td>
                    <td className="py-2.5 px-4 font-mono">{s.username}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          s.status === 'COMPLETADA'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                      {formatPEN(s.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'reporte_compras' && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">RUC</th>
                  <th className="py-3 px-4">Proveedor</th>
                  <th className="py-3 px-4">Comprobante</th>
                  <th className="py-3 px-4 text-right">Ítems</th>
                  <th className="py-3 px-4 text-right">Total Compra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{p.code}</td>
                    <td className="py-2.5 px-4 font-mono">{p.date}</td>
                    <td className="py-2.5 px-4 font-mono">{p.supplierRuc}</td>
                    <td className="py-2.5 px-4 font-medium">{p.supplierName}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {p.receiptType} {p.receiptNumber}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.items.length}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                      {formatPEN(p.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'reporte_ventas_usuario' && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">Usuario / Cajero</th>
                <th className="py-3 px-4 text-right">Cantidad de Ventas</th>
                <th className="py-3 px-4 text-right">Ticket Promedio</th>
                <th className="py-3 px-4 text-right">Total Vendido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {userSalesRows.map((u) => {
                const isExpanded = expandedUsername === u.username;
                return (
                  <React.Fragment key={u.username}>
                    <tr
                      ref={isExpanded ? expandedUserRow : undefined}
                      onClick={() => setExpandedUsername(isExpanded ? null : u.username)}
                      className={`cursor-pointer hover:bg-slate-50 ${isExpanded ? 'bg-emerald-50' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={isExpanded ? detailId : undefined}
                          className="inline-flex cursor-pointer items-center gap-2 rounded text-left focus-visible:outline-2 focus-visible:outline-emerald-700"
                        >
                          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-emerald-700 ${isExpanded ? 'rotate-180' : ''}`} />
                          {u.username}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{u.sales.length}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPEN(u.avgTicket)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700">
                        {formatPEN(u.total)}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr ref={expandedDetailRow} id={detailId}>
                        <td colSpan={4} className="bg-slate-50 px-4 py-4">
                          <h3 className="mb-2 font-semibold text-slate-900">Productos vendidos por {u.username}</h3>
                          <ul className="divide-y divide-slate-200">
                            {u.sales.flatMap((sale) => sale.items.map((item) => (
                              <li key={JSON.stringify([sale.id, item.id])} className="flex items-start justify-between gap-3 py-2">
                                <div className="min-w-0">
                                  <p className="break-words font-semibold text-slate-900">{item.medicineName}</p>
                                  <p className="mt-0.5 text-slate-600">
                                    {item.quantity} × {item.unitMeasureLabel} · {sale.correlative} · {sale.date}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono tabular-nums">{formatPEN(item.subtotal)}</span>
                              </li>
                            )))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'reporte_cajas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs font-medium text-slate-500">Ingresos por Ventas</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(cashReportData.income)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs font-medium text-slate-500">Gastos de Caja Chica</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-red-700 mt-1">
                - {formatPEN(cashReportData.outflow)}
              </p>
            </div>
            <div className="bg-pink-50 border border-pink-200 rounded-2xl p-5">
              <span className="text-xs font-semibold text-pink-800">Saldo Neto</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-pink-900 mt-1">
                {formatPEN(cashReportData.netBalance)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-700">
              Detalle de Egresos de Caja Chica
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-4">Categoría</th>
                  <th className="py-2.5 px-4">Concepto</th>
                  <th className="py-2.5 px-4">Usuario</th>
                  <th className="py-2.5 px-4 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cashReportData.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No hay egresos registrados en el período.
                    </td>
                  </tr>
                ) : (
                  cashReportData.expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-4 font-mono">{ex.date}</td>
                      <td className="py-2.5 px-4 font-semibold">{ex.category}</td>
                      <td className="py-2.5 px-4">{ex.concept}</td>
                      <td className="py-2.5 px-4 font-mono">{ex.username}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-red-700 tabular-nums">
                        - {formatPEN(ex.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
